using System.Data;
using System.Security.Claims;
using System.Text.Json;
using GearFlow.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Controllers;

public record EstimateLine(string Type, string Name, decimal Quantity, decimal UnitPriceNet, int VatRate);
public record PublishEstimate(int PreviousVersion, List<EstimateLine>? Lines, string? Note);
public record EstimateDecision(int Version, bool? Accept);
public record OrderMessage(string? Text);
public record OrderReport(string Status, string? Diagnosis, string? Summary);

[ApiController, Authorize, Route("api/Orders")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class OrdersController(GearFlowDbContext db, TimeProvider clock) : ControllerBase
{
    private int? UserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private bool Staff => User.IsInRole("Admin") || User.IsInRole("Advisor");
    private DateTime Now => clock.GetUtcNow().UtcDateTime;
    private static DateTime Utc(DateTime date) => DateTime.SpecifyKind(date, DateTimeKind.Utc);
    private IQueryable<WorkOrder> Visible => Staff ? db.WorkOrders :
        db.WorkOrders.Where(o => UserId != null && o.ClientId == UserId && o.Vehicle.OwnerId == UserId);

    private IQueryable<OrderEvent> InboxEvents => db.OrderEvents.Where(e => e.ClientId == UserId &&
        e.Kind != "Client" && e.Kind != "Accepted" && e.Kind != "Declined" &&
        (e.WorkOrder != null && e.WorkOrder.ClientId == UserId && e.WorkOrder.Vehicle.OwnerId == UserId ||
         e.Booking != null && e.Booking.ClientId == UserId && e.Booking.Vehicle.OwnerId == UserId));

    [AllowAnonymous, HttpGet("inbox")]
    public async Task<IActionResult> Inbox()
    {
        if (UserId == null) return Ok(new { role = "Guest" });
        if (Staff) return Ok(new { role = "Advisor" });
        if (!User.IsInRole("Client")) return Ok(new { role = "Guest" });
        var items = await InboxEvents.OrderByDescending(e => e.Id).Take(100)
            .Select(e => new
            {
                e.Id, e.Kind, e.Text, CreatedAt = Utc(e.CreatedAt), Read = e.ReadAt != null,
                OrderId = e.WorkOrderId, OrderNumber = e.WorkOrder == null ? null : e.WorkOrder.OrderNumber,
                TrackingToken = e.Booking != null ? e.Booking.PublicTrackingToken :
                    e.WorkOrder != null && e.WorkOrder.Booking != null &&
                    e.WorkOrder.Booking.ClientId == e.ClientId && e.WorkOrder.Booking.VehicleId == e.WorkOrder.VehicleId &&
                    e.WorkOrder.Booking.Status == "Confirmed" ? e.WorkOrder.Booking.PublicTrackingToken : (Guid?)null
            }).ToListAsync();
        return Ok(new { role = "Client", items, unread = await InboxEvents.CountAsync(e => e.ReadAt == null) });
    }

    [HttpPost("inbox/{through:int}/read")]
    public async Task<IActionResult> MarkRead(int through, [FromQuery] bool single = false)
    {
        var now = Now;
        await InboxEvents.Where(e => e.Id <= through && (!single || e.Id == through) && e.ReadAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(e => e.ReadAt, now));
        return NoContent();
    }

    [Authorize(Roles = "Admin,Advisor"), HttpGet]
    public async Task<IActionResult> List()
    {
        return Ok(await db.WorkOrders.OrderByDescending(o => o.CreatedAt).Select(o => new
        {
            o.Id, o.OrderNumber, o.Status, o.Vehicle.Brand, o.Vehicle.Model, o.Vehicle.LicensePlate,
            o.EstimateStatus, HasClient = o.ClientId != null
        }).ToListAsync());
    }

    private static decimal Round(decimal amount) => Math.Round(amount, 2, MidpointRounding.AwayFromZero);
    private static object EstimateView(OrderEstimate estimate)
    {
        var lines = JsonSerializer.Deserialize<EstimateLine[]>(estimate.LinesJson)!.Select(l =>
        {
            var net = Round(l.Quantity * l.UnitPriceNet);
            var vat = Round(net * l.VatRate / 100);
            return new { l.Type, l.Name, l.Quantity, l.UnitPriceNet, l.VatRate, net, vat, gross = net + vat };
        }).ToArray();
        return new
        {
            estimate.Version, estimate.Status, estimate.Note, PublishedAt = Utc(estimate.PublishedAt),
            DecidedAt = estimate.DecidedAt is DateTime time ? (DateTime?)Utc(time) : null,
            currency = "PLN", lines, net = lines.Sum(l => l.net), vat = lines.Sum(l => l.vat),
            gross = lines.Sum(l => l.gross)
        };
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Details(int id)
    {
        var order = await Visible.AsNoTracking().Where(o => o.Id == id).Select(o => new
        {
            o.Id, o.OrderNumber, o.Status, o.ClientId, o.Vehicle.Brand, o.Vehicle.Model, o.Vehicle.LicensePlate,
            o.ClientFaultDescription, o.MechanicDiagnosis, o.WorkSummary, o.IntakeMileage,
            receivedAt = Utc(o.CreatedAt)
        }).SingleOrDefaultAsync();
        if (order == null) return NotFound();
        var estimates = await db.OrderEstimates.AsNoTracking()
            .Where(e => e.WorkOrderId == id && e.ClientId == order.ClientId)
            .OrderByDescending(e => e.Version).ToListAsync();
        var messages = await db.OrderEvents.Where(e => e.WorkOrderId == id && e.ClientId == order.ClientId &&
                (e.Kind == "Client" || e.Kind == "Advisor"))
            .OrderBy(e => e.Id).Select(e => new { e.Id, e.Kind, e.Text, CreatedAt = Utc(e.CreatedAt) }).ToListAsync();
        return Ok(new
        {
            order.Id, order.OrderNumber, order.Status, order.Brand, order.Model, order.LicensePlate,
            order.ClientFaultDescription, order.MechanicDiagnosis, order.WorkSummary, order.IntakeMileage,
            order.receivedAt, hasClient = order.ClientId != null, estimates = estimates.Select(EstimateView), messages
        });
    }

    [HttpPost("{id:int}/messages")]
    public async Task<IActionResult> Message(int id, OrderMessage request)
    {
        if (string.IsNullOrWhiteSpace(request.Text) || request.Text.Length > 1000)
            return BadRequest(new { message = "Wpisz wiadomość do 1000 znaków." });
        var order = await Visible.SingleOrDefaultAsync(o => o.Id == id && o.ClientId != null);
        if (order == null) return NotFound();
        OrderEvent.Record(db, order, Staff ? "Advisor" : "Client", request.Text.Trim(), Now);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [Authorize(Roles = "Admin,Advisor"), HttpPost("{id:int}/estimates")]
    public async Task<IActionResult> Publish(int id, PublishEstimate request)
    {
        if (UserId is not int author) return Unauthorized();
        if (request.Lines is not { Count: > 0 and <= 100 } || request.Note?.Length > 1000 ||
            request.Lines.Any(l => l == null || l.Type is not ("Part" or "Labor") ||
                string.IsNullOrWhiteSpace(l.Name) || l.Name.Length > 250 ||
                l.Quantity is <= 0 or > 10000 || l.UnitPriceNet is < 0 or > 1000000 ||
                l.VatRate is < 0 or > 100 || Round(l.Quantity) != l.Quantity || Round(l.UnitPriceNet) != l.UnitPriceNet))
            return BadRequest(new { message = "Sprawdź pozycje, ilości, ceny netto i stawki VAT." });

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await db.WorkOrders.SingleOrDefaultAsync(o => o.Id == id);
        if (order?.ClientId is not int client) return NotFound();
        var last = await db.OrderEstimates.Where(e => e.WorkOrderId == id)
            .OrderByDescending(e => e.Version).FirstOrDefaultAsync();
        if ((last?.Version ?? 0) != request.PreviousVersion || order.Status is "Completed" or "Cancelled")
            return Conflict(new { message = "Zlecenie lub kosztorys uległy zmianie. Odśwież dane." });
        if (last?.Status == "Pending") last.Status = "Superseded";
        var estimate = new OrderEstimate
        {
            WorkOrderId = id, ClientId = client, AdvisorId = author, PublishedAt = Now,
            Version = request.PreviousVersion + 1, Note = request.Note?.Trim(),
            LinesJson = JsonSerializer.Serialize(request.Lines.Select(l => l with { Name = l.Name.Trim() }))
        };
        db.OrderEstimates.Add(estimate);
        order.EstimateStatus = "Pending";
        order.Status = "AwaitingApproval";
        OrderEvent.Record(db, order, "Estimate", $"Kosztorys do akceptacji · wersja {estimate.Version}", Now);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(EstimateView(estimate));
    }

    [Authorize(Roles = "Client"), HttpPost("{id:int}/decision")]
    public async Task<IActionResult> Decide(int id, EstimateDecision request)
    {
        if (request.Accept == null) return BadRequest();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await Visible.SingleOrDefaultAsync(o => o.Id == id && o.ClientId == UserId);
        if (order == null) return NotFound();
        var estimate = await db.OrderEstimates.Where(e => e.WorkOrderId == id && e.ClientId == UserId)
            .OrderByDescending(e => e.Version).FirstOrDefaultAsync();
        if (estimate == null || estimate.Version != request.Version || estimate.Status != "Pending" ||
            order.Status != "AwaitingApproval")
            return Conflict(new { message = "Ta wersja nie jest już dostępna do akceptacji. Odśwież zlecenie." });
        estimate.Status = order.EstimateStatus = request.Accept.Value ? "Accepted" : "Declined";
        estimate.DecidedAt = Now;
        order.Status = request.Accept.Value ? "EstimateAccepted" : "EstimateDeclined";
        OrderEvent.Record(db, order, estimate.Status, $"Wersja {estimate.Version}", Now);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return NoContent();
    }

    [Authorize(Roles = "Admin,Advisor"), HttpPatch("{id:int}/report")]
    public async Task<IActionResult> Report(int id, OrderReport report)
    {
        if (!RepairStages.IsKnown(report.Status) || report.Diagnosis?.Length > 1500 || report.Summary?.Length > 1500)
            return BadRequest(new { message = "Sprawdź status i długość opisów." });
        var order = await db.WorkOrders.FindAsync(id);
        if (order == null) return NotFound();
        if (order.Status != report.Status && (report.Status is "EstimateAccepted" or "EstimateDeclined" or "AwaitingApproval"
            || order.EstimateStatus == "Pending"))
            return Conflict(new { message = "Ten etap zależy od decyzji dotyczącej kosztorysu." });
        if (order.Status != report.Status)
            OrderEvent.Record(db, order, "Status", report.Status, Now);
        else if (order.WorkSummary != report.Summary || order.MechanicDiagnosis != report.Diagnosis)
            OrderEvent.Record(db, order, "Report", "Zaktualizowano diagnozę lub opis prac.", Now);
        order.MechanicDiagnosis = report.Diagnosis?.Trim();
        order.WorkSummary = report.Summary?.Trim();
        order.Status = report.Status;
        order.CompletedAt = report.Status == "Completed" ? order.CompletedAt ?? Now : null;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [Authorize(Roles = "Admin,Advisor"), HttpGet("{id:int}/export")]
    public async Task<IActionResult> Export(int id)
    {
        var estimate = await db.OrderEstimates.Include(e => e.WorkOrder)
            .Where(e => e.WorkOrderId == id && e.ClientId == e.WorkOrder.ClientId)
            .OrderByDescending(e => e.Version).FirstOrDefaultAsync();
        if (estimate == null) return NotFound();
        if (estimate.Status != "Accepted") return Conflict(new { message = "Brak zaakceptowanej wersji." });
        return Ok(new
        {
            source = "GearFlow", externalId = $"order-{id}-v{estimate.Version}",
            estimate.WorkOrder.OrderNumber, estimate.ClientId, estimate.WorkOrder.VehicleId,
            estimate = EstimateView(estimate)
        });
    }
}

using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GearFlow.Api.Models;

[Route("api/[controller]")]
[ApiController]
[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,Advisor,Mechanic")]
public class WorkOrdersController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    private readonly TimeProvider _clock;
    public WorkOrdersController(GearFlowDbContext context, TimeProvider clock)
    {
        _context = context;
        _clock = clock;
    }

    // GET: api/WorkOrder
    [HttpGet]
    public async Task<ActionResult<IEnumerable<WorkOrder>>> GetWorkOrder()
    {
        return await _context.WorkOrders.ToListAsync();
    }

    // GET: api/WorkOrder/5
    [HttpGet("{id}")]
    public async Task<ActionResult<WorkOrder>> GetWorkOrder(int id)
    {
        var workorder = await _context.WorkOrders.FindAsync(id);

        if (workorder == null)
        {
            return NotFound();
        }

        return workorder;
    }

    // PUT: api/WorkOrder/5
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPut("{id}")]
    public async Task<IActionResult> PutWorkOrder(int? id, WorkOrder workorder)
    {
        if (id != workorder.Id)
        {
            return BadRequest();
        }

        var original = await _context.WorkOrders.AsNoTracking().SingleOrDefaultAsync(w => w.Id == id);
        if (original == null) return NotFound();
        if (workorder.ClientId != original.ClientId || workorder.VehicleId != original.VehicleId ||
            workorder.BookingId != original.BookingId)
            return Conflict(new { message = "Nie można zmienić powiązania z rezerwacją." });
        if (workorder.Status != original.Status && !RepairStages.CanSet(original, workorder.Status))
            return BadRequest(new { message = "Nieprawidłowy status naprawy." });

        workorder.EstimateStatus = original.EstimateStatus;
        workorder.CreatedAt = original.CreatedAt;
        workorder.PublicTrackingToken = original.PublicTrackingToken;
        _context.Entry(workorder).State = EntityState.Modified;
        if (workorder.Status != original.Status)
            OrderEvent.Record(_context, workorder, "Status", workorder.Status, _clock.GetUtcNow().UtcDateTime);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!WorkOrderExists(id))
            {
                return NotFound();
            }
            else
            {
                throw;
            }
        }

        return NoContent();
    }

    [HttpPost("from-booking/{bookingId:int}")]
    public async Task<ActionResult<WorkOrder>> ReceiveVehicle(int bookingId, ReceiveVehicleRequest request)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var advisorId))
            return Unauthorized();
        return await CreateOrder(new WorkOrder
        {
            BookingId = bookingId, AdvisorId = advisorId, IntakeMileage = request.IntakeMileage
        });
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateRepairStatus(int id, RepairStatusRequest request)
    {
        if (!RepairStages.IsKnown(request.Status))
            return BadRequest(new { message = "Nieprawidłowy status naprawy." });
        var order = await _context.WorkOrders.FindAsync(id);
        if (order == null) return NotFound();
        if (!RepairStages.CanSet(order, request.Status))
            return Conflict(new { message = "Etap zależy od decyzji dotyczącej kosztorysu." });
        if (order.Status != request.Status)
            OrderEvent.Record(_context, order, "Status", request.Status, _clock.GetUtcNow().UtcDateTime);
        order.Status = request.Status;
        order.CompletedAt = request.Status == "Completed" ? order.CompletedAt ?? _clock.GetUtcNow().UtcDateTime : null;
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // POST: api/WorkOrders
    [HttpPost]
    public Task<ActionResult<WorkOrder>> PostWorkOrder(WorkOrder workOrder) => CreateOrder(workOrder);

    private async Task<ActionResult<WorkOrder>> CreateOrder(WorkOrder workOrder)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (workOrder.BookingId is int bookingId)
        {
            var booking = await _context.Bookings.FindAsync(bookingId);
            if (booking == null) return NotFound();
            if (booking.Status != "Confirmed")
                return Conflict(new { message = "Najpierw potwierdź rezerwację." });
            if (await _context.WorkOrders.AnyAsync(w => w.BookingId == bookingId))
                return Conflict(new { message = "Pojazd został już przyjęty z tej rezerwacji." });

            workOrder.VehicleId = booking.VehicleId;
            workOrder.ClientId = booking.ClientId;
            workOrder.GuestPhone = booking.ClientId == null ? booking.ContactPhone : null;
            workOrder.ClientFaultDescription = booking.FaultDescription;
            workOrder.Status = "Received";
            workOrder.CompletedAt = null;
        }

        // Zlecenie z rezerwacji powstaje dopiero przy fizycznym przyjęciu pojazdu.
        workOrder.CreatedAt = _clock.GetUtcNow().UtcDateTime;
        var currentYear = workOrder.CreatedAt.Year;
        var prefix = $"ZL/{currentYear}/";

        // Pobierz ostatni numer zlecenia z bieżącego roku
        var lastOrder = await _context.WorkOrders
            .Where(w => w.OrderNumber.StartsWith(prefix))
            .OrderByDescending(w => w.Id)
            .FirstOrDefaultAsync();

        int nextNumber = 1;
        if (lastOrder != null)
        {
            var parts = lastOrder.OrderNumber.Split('/');
            if (parts.Length == 3 && int.TryParse(parts[2], out int lastSeq))
            {
                nextNumber = lastSeq + 1;
            }
        }

        workOrder.OrderNumber = $"{prefix}{nextNumber:D3}"; // np. ZL/2026/001
        workOrder.PublicTrackingToken = Guid.NewGuid();

        if (string.IsNullOrWhiteSpace(workOrder.Status))
            workOrder.Status = "Received";

        workOrder.EstimateStatus = "Draft";
        if (!RepairStages.CanSet(workOrder, workOrder.Status))
            return BadRequest(new { message = "Nieprawidłowy status naprawy." });

        _context.WorkOrders.Add(workOrder);
        OrderEvent.Record(_context, workOrder, "Status", workOrder.Status, workOrder.CreatedAt);
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();

        return CreatedAtAction("GetWorkOrder", new { id = workOrder.Id }, workOrder);
    }

    // DELETE: api/WorkOrder/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteWorkOrder(int? id)
    {
        var workorder = await _context.WorkOrders.FindAsync(id);
        if (workorder == null)
        {
            return NotFound();
        }

        if (await _context.OrderEvents.AnyAsync(e => e.WorkOrderId == id) ||
            await _context.OrderEstimates.AnyAsync(e => e.WorkOrderId == id))
            return Conflict(new { message = "Nie można usunąć zlecenia z zapisaną historią." });

        _context.WorkOrders.Remove(workorder);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private bool WorkOrderExists(int? id)
    {
        return _context.WorkOrders.Any(e => e.Id == id);
    }
}

public record ReceiveVehicleRequest([Range(0, int.MaxValue)] int IntakeMileage);
public record RepairStatusRequest([Required] string Status);

internal static class RepairStages
{
    public static bool CanSet(WorkOrder order, string status) =>
        IsKnown(status) && status is not ("EstimateAccepted" or "EstimateDeclined")
        && (order.EstimateStatus != "Pending" || order.Status == status);

    public static bool IsKnown(string status) => status is "Received" or "Diagnostics" or "AwaitingApproval"
        or "EstimateAccepted" or "EstimateDeclined"
        or "WaitingForParts" or "InProgress" or "QualityCheck" or "Ready" or "Completed" or "Rejected" or "Cancelled";
}

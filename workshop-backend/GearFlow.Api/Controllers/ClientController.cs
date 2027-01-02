using System.Security.Claims;
using GearFlow.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class ClientController(GearFlowDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Profile()
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            return Unauthorized();

        var profile = await db.Users.Where(u => u.Id == id)
            .Select(u => new
            {
                u.FirstName, u.LastName, u.Email, u.Phone,
                Vehicles = u.Vehicles.OrderBy(v => v.Brand).ThenBy(v => v.Model)
                    .Select(v => new
                    {
                        v.Id, v.Brand, v.Model, v.Year, v.FuelType,
                        v.TransmissionType, v.LicensePlate, v.Vin
                    }).ToList()
            }).SingleOrDefaultAsync();
        return profile == null ? Unauthorized() : Ok(profile);
    }

    [HttpPost("vehicles")]
    public async Task<IActionResult> AddVehicle(CreateVehicleRequest request)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            || !await db.Users.AnyAsync(u => u.Id == id))
            return Unauthorized();
        if (request.ValidationError() is { } message)
            return BadRequest(new { message });

        var vehicle = request.ToVehicle(id);
        db.Vehicles.Add(vehicle);
        await db.SaveChangesAsync();
        return Ok(new
        {
            vehicle.Id, vehicle.Brand, vehicle.Model, vehicle.Year, vehicle.FuelType,
            vehicle.TransmissionType, vehicle.LicensePlate, vehicle.Vin
        });
    }

    [HttpGet("vehicles/{vehicleId:int}")]
    public async Task<IActionResult> VehicleDetails(int vehicleId)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            return Unauthorized();

        var vehicle = await db.Vehicles.Where(v => v.Id == vehicleId && v.OwnerId == id)
            .Select(v => new
            {
                v.Id, v.Brand, v.Model, v.Year, v.FuelType, v.TransmissionType, v.LicensePlate, v.Vin,
                v.EngineCode, v.Mileage, v.TechnicalInspectionDate, v.InsuranceExpiryDate, v.NextOilChangeMileage
            }).SingleOrDefaultAsync();
        return vehicle == null ? NotFound() : Ok(vehicle);
    }

    [HttpPatch("vehicles/{vehicleId:int}")]
    public async Task<IActionResult> CompleteVehicle(int vehicleId, CreateVehicleRequest request)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            return Unauthorized();
        if (request.ValidationError() is { } message)
            return BadRequest(new { message });

        var data = request.ToVehicle(id);
        if (data.Year == null && data.FuelType == null && data.TransmissionType == null
            && data.LicensePlate == "BRAK" && data.Vin == null)
            return BadRequest(new { message = "Uzupełnij przynajmniej jedno puste pole." });

        // Warunki sprawdzamy w tym samym UPDATE, żeby nie nadpisać równoczesnego wpisu warsztatu.
        var owned = db.Vehicles.Where(v => v.Id == vehicleId && v.OwnerId == id);
        var target = owned.Where(v => v.Brand == data.Brand && v.Model == data.Model);
        if (data.Year != null) target = target.Where(v => v.Year == null);
        if (data.FuelType != null) target = target.Where(v => string.IsNullOrWhiteSpace(v.FuelType));
        if (data.TransmissionType != null) target = target.Where(v => string.IsNullOrWhiteSpace(v.TransmissionType));
        if (data.LicensePlate != "BRAK")
            target = target.Where(v => v.LicensePlate == "BRAK" || string.IsNullOrWhiteSpace(v.LicensePlate));
        if (data.Vin != null) target = target.Where(v => string.IsNullOrWhiteSpace(v.Vin));

        var updated = await target.ExecuteUpdateAsync(setters =>
        {
            if (data.Year != null) setters.SetProperty(v => v.Year, data.Year);
            if (data.FuelType != null) setters.SetProperty(v => v.FuelType, data.FuelType);
            if (data.TransmissionType != null) setters.SetProperty(v => v.TransmissionType, data.TransmissionType);
            if (data.LicensePlate != "BRAK") setters.SetProperty(v => v.LicensePlate, data.LicensePlate);
            if (data.Vin != null) setters.SetProperty(v => v.Vin, data.Vin);
        });
        if (updated == 0)
        {
            if (!await owned.AnyAsync()) return NotFound();
            return Conflict(new { message = "Dane pojazdu się zmieniły. Sprawdź aktualne wartości." });
        }
        return await VehicleDetails(vehicleId);
    }

    [HttpGet("history")]
    public async Task<IActionResult> History()
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            return Unauthorized();

        var bookings = await db.Bookings.Where(b => b.ClientId == id)
            .OrderByDescending(b => b.CreatedAt).ThenByDescending(b => b.Id)
            .Select(b => new
            {
                TrackingToken = b.PublicTrackingToken, b.Status, b.PreferredDate,
                CreatedAt = DateTime.SpecifyKind(b.CreatedAt, DateTimeKind.Utc),
                b.Vehicle.Brand, b.Vehicle.Model
            }).ToListAsync();
        var orders = await db.WorkOrders.Where(o => o.ClientId == id)
            .OrderByDescending(o => o.CreatedAt)
            .Select(o => new
            {
                o.Id, o.OrderNumber, o.Status, o.Vehicle.Brand, o.Vehicle.Model, o.EstimateStatus,
                CreatedAt = DateTime.SpecifyKind(o.CreatedAt, DateTimeKind.Utc),
                TrackingToken = o.Booking != null && o.Booking.ClientId == id
                    && o.Booking.VehicleId == o.VehicleId && o.Booking.Status == "Confirmed"
                    ? (Guid?)o.Booking.PublicTrackingToken : null
            }).ToListAsync();
        return Ok(new { bookings, orders });
    }
}

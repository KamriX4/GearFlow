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
                b.Vehicle.Brand, b.Vehicle.Model
            }).ToListAsync();
        var orders = await db.WorkOrders.Where(o => o.ClientId == id)
            .OrderByDescending(o => o.CreatedAt)
            .Select(o => new
            {
                o.OrderNumber, o.Status, o.CreatedAt, o.Vehicle.Brand, o.Vehicle.Model
            }).ToListAsync();
        return Ok(new { bookings, orders });
    }
}

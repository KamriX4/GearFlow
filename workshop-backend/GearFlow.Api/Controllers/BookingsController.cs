using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using GearFlow.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Controllers;

[Route("api/[controller]")]
[ApiController]
public class BookingsController : ControllerBase
{
    private readonly GearFlowDbContext _context;

    public BookingsController(GearFlowDbContext context)
    {
        _context = context;
    }

    // GET: api/Bookings
    [HttpGet]
    public async Task<ActionResult<IEnumerable<Booking>>> GetBooking()
    {
        return await _context.Bookings.ToListAsync();
    }

    // GET: api/Bookings/5
    [HttpGet("{id}")]
    public async Task<ActionResult<Booking>> GetBooking(int id)
    {
        var booking = await _context.Bookings.FindAsync(id);

        if (booking == null)
        {
            return NotFound();
        }

        return booking;
    }

    private const int MaxBookingsPerDay = 5;
    private const int MaxBookingsPerSlot = 2;
    private const int MaxBookingsLastSlot = 1; // dla ostatniego slotu 14:30

    // GET: api/Bookings/availability?date=2026-12-02
    [HttpGet("availability")]
    public async Task<ActionResult<object>> GetAvailability([FromQuery] DateTime date)
    {
        var dayBookings = await _context.Bookings
            .Where(b => b.PreferredDate.Date == date.Date && b.Status != "Cancelled")
            .Select(b => b.PreferredDate.ToString("HH:mm"))
            .ToListAsync();

        var totalToday = dayBookings.Count;
        var isDayFull = totalToday >= MaxBookingsPerDay;

        var slotCounts = dayBookings
            .GroupBy(h => h)
            .ToDictionary(g => g.Key, g => g.Count());

        var fullSlots = new List<string>();
        foreach (var kvp in slotCounts)
        {
            var limitForThisSlot = kvp.Key == "14:30" ? MaxBookingsLastSlot : MaxBookingsPerSlot;
            if (kvp.Value >= limitForThisSlot)
            {
                fullSlots.Add(kvp.Key);
            }
        }

        return Ok(new
        {
            isDayFull,
            remainingDaily = Math.Max(0, MaxBookingsPerDay - totalToday),
            fullSlots
        });
    }

    // PUT: api/Bookings/5
    [HttpPut("{id}")]
    public async Task<IActionResult> PutBooking(int? id, Booking booking)
    {
        if (id != booking.Id)
        {
            return BadRequest();
        }

        _context.Entry(booking).State = EntityState.Modified;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!BookingExists(id))
            {
                return NotFound();
            }
            throw;
        }

        return NoContent();
    }

    // POST: api/Bookings (gość + zalogowany klient w jednym endpoincie)
    [HttpPost]
    public async Task<ActionResult<object>> PostBooking([FromBody] CreateBookingRequest req)
    {
        int? currentUserId = null;
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (int.TryParse(userIdClaim, out var parsedUserId))
        {
            currentUserId = parsedUserId;
        }

        if (currentUserId == null && string.IsNullOrWhiteSpace(req.GuestName))
        {
            return BadRequest(new { message = "Podaj imię i nazwisko." });
        }

        if (req.PreferredDate.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday)
        {
            return BadRequest(new { message = "Warsztat jest czynny od poniedziałku do piątku." });
        }

        var hourStr = req.PreferredDate.ToString("HH:mm");
        var dayBookings = await _context.Bookings
            .Where(b => b.PreferredDate.Date == req.PreferredDate.Date && b.Status != "Cancelled")
            .ToListAsync();

        if (dayBookings.Count >= MaxBookingsPerDay)
        {
            return Conflict(new { message = "Wybrany dzień osiągnął już limit przyjęć. Wybierz kolejną wolną datę." });
        }

        var slotLimit = hourStr == "14:30" ? MaxBookingsLastSlot : MaxBookingsPerSlot;
        var currentInSlot = dayBookings.Count(b => b.PreferredDate.ToString("HH:mm") == hourStr);

        if (currentInSlot >= slotLimit)
        {
            return Conflict(new { message = "Na tę godzinę mamy już komplet przyjęć. Wybierz inną godzinę tego dnia." });
        }

        int vehicleId;

        if (req.VehicleId.HasValue && req.VehicleId.Value > 0)
        {
            var existingVehicle = await _context.Vehicles
                .FirstOrDefaultAsync(v => v.Id == req.VehicleId.Value && v.OwnerId == currentUserId);

            if (existingVehicle == null)
            {
                return BadRequest(new { message = "Wybrany pojazd nie należy do Twojego konta." });
            }

            vehicleId = existingVehicle.Id;
        }
        else
        {
            if (string.IsNullOrWhiteSpace(req.Brand) || string.IsNullOrWhiteSpace(req.Model))
            {
                return BadRequest(new { message = "Podaj markę i model pojazdu." });
            }

            var newVehicle = new Vehicle
            {
                OwnerId = currentUserId,
                Brand = req.Brand.Trim(),
                Model = req.Model.Trim(),
                Year = req.Year,
                FuelType = string.IsNullOrWhiteSpace(req.FuelType) ? null : req.FuelType.Trim(),
                TransmissionType = string.IsNullOrWhiteSpace(req.TransmissionType) ? null : req.TransmissionType.Trim(),
                LicensePlate = string.IsNullOrWhiteSpace(req.LicensePlate)
                    ? "BRAK"
                    : req.LicensePlate.Trim().ToUpper(),
                Vin = string.IsNullOrWhiteSpace(req.Vin) ? null : req.Vin.Trim().ToUpper()
            };

            _context.Vehicles.Add(newVehicle);
            await _context.SaveChangesAsync();
            vehicleId = newVehicle.Id;
        }

        var categories = await _context.ServiceCategories
            .Where(c => req.CategoryIds.Contains(c.Id) && c.IsActive)
            .ToListAsync();

        if (categories.Count == 0)
        {
            return BadRequest(new { message = "Wybierz przynajmniej jedną kategorię usługi." });
        }

        var booking = new Booking
        {
            ClientId = currentUserId,
            VehicleId = vehicleId,
            PreferredDate = req.PreferredDate,
            FaultDescription = req.FaultDescription.Trim(),
            ContactPhone = req.ContactPhone.Trim(),
            GuestName = currentUserId == null ? req.GuestName?.Trim() : null,
            GuestEmail = currentUserId == null && !string.IsNullOrWhiteSpace(req.GuestEmail)
                ? req.GuestEmail.Trim()
                : null,
            Status = "Pending",
            CreatedAt = DateTime.UtcNow,
            Categories = categories
        };

        _context.Bookings.Add(booking);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            id = booking.Id,
            status = booking.Status,
            preferredDate = booking.PreferredDate
        });
    }

    // DELETE: api/Bookings/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteBooking(int? id)
    {
        var booking = await _context.Bookings.FindAsync(id);
        if (booking == null)
        {
            return NotFound();
        }

        _context.Bookings.Remove(booking);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private bool BookingExists(int? id)
    {
        return _context.Bookings.Any(e => e.Id == id);
    }

    // PATCH: api/Bookings/5/status
    [HttpPatch("{id}/status")]
    public async Task<IActionResult> UpdateBookingStatus(int id, [FromBody] UpdateBookingStatusRequest req)
    {
        var allowedStatuses = new[] { "Pending", "Confirmed", "Cancelled" };
        if (!allowedStatuses.Contains(req.Status))
        {
            return BadRequest(new { message = "Nieprawidłowy status rezerwacji." });
        }

        var booking = await _context.Bookings.FindAsync(id);
        if (booking == null)
        {
            return NotFound(new { message = "Nie znaleziono rezerwacji." });
        }

        booking.Status = req.Status;
        await _context.SaveChangesAsync();

        return Ok(new
        {
            id = booking.Id,
            status = booking.Status
        });
    }

}

public record UpdateBookingStatusRequest([Required] string Status);
public record CreateBookingRequest(
    int? VehicleId,
    string? Brand,
    string? Model,
    int? Year,
    string? FuelType,
    string? TransmissionType,
    string? LicensePlate,
    string? Vin,
    [Required] DateTime PreferredDate,
    [Required, MinLength(5)] string FaultDescription,
    [Required] string ContactPhone,
    string? GuestName,
    string? GuestEmail,
    [Required, MinLength(1)] List<int> CategoryIds
);
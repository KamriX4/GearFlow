using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using GearFlow.Api.Models;
using GearFlow.Api.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin,Advisor,Mechanic")]
public class BookingsController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    private readonly BookingNotifications _notifications;
    private readonly ITimeLimitedDataProtector _guestRetry;

    public BookingsController(GearFlowDbContext context, IDataProtectionProvider protection,
        BookingNotifications notifications)
    {
        _context = context;
        _notifications = notifications;
        _guestRetry = protection.CreateProtector("GearFlow.GuestRetry.v1").ToTimeLimitedDataProtector();
    }

    // GET: api/Bookings
    [HttpGet]
    public async Task<ActionResult<IEnumerable<Booking>>> GetBooking()
    {
        return await _context.Bookings.ToListAsync();
    }

    [HttpGet("queue"), Authorize(Roles = "Admin,Advisor")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Queue()
    {
        var visits = await _context.Bookings.AsNoTracking()
            .Where(b => (b.Status == "Pending" || b.Status == "Confirmed") && !b.WorkOrders.Any())
            .OrderBy(b => b.PreferredDate).ThenBy(b => b.Id)
            .Select(b => new
            {
                b.Id, b.Status, b.PreferredDate, b.ContactPhone, b.FaultDescription,
                b.Vehicle.Brand, b.Vehicle.Model, b.Vehicle.LicensePlate,
                name = b.Client == null ? b.GuestName : b.Client.FirstName + " " + b.Client.LastName,
                services = b.Categories.OrderBy(c => c.Id).Select(c => c.Name).ToList()
            }).ToListAsync();
        return Ok(visits);
    }

    // GET: api/Bookings/5
    [HttpGet("{id:int}")]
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

    // Token w treści żądania, poza adresem zapisywanym w logach HTTP.
    [AllowAnonymous]
    [HttpPost("status")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Track([FromBody] TrackBookingRequest req)
    {
        if (req.Token == Guid.Empty) return NotFound();
        var result = await _context.Bookings
            .Where(b => b.PublicTrackingToken == req.Token)
            .Select(b => new
            {
                b.VehicleId, b.ClientId,
                order = b.WorkOrders.OrderBy(w => w.Id)
                    .Select(w => new { w.Status, w.CreatedAt, w.VehicleId, w.ClientId })
                    .FirstOrDefault(),
                status = b.Status,
                preferredDate = b.PreferredDate,
                rejectionReason = b.Status == "Rejected" ? b.RejectionReason : null
            })
            .SingleOrDefaultAsync();
        if (result == null) return NotFound();
        if (result.status == "Confirmed" && result.order is { } order &&
            order.VehicleId == result.VehicleId && order.ClientId == result.ClientId)
        {
            return Ok(new
            {
                result.status, result.preferredDate, result.rejectionReason,
                repair = new
                {
                    status = RepairStages.IsKnown(order.Status) ? order.Status : "Unknown",
                    // SQL Server nie zachowuje DateTimeKind dla zapisanego czasu UTC.
                    receivedAt = DateTime.SpecifyKind(order.CreatedAt, DateTimeKind.Utc)
                }
            });
        }
        return Ok(new { result.status, result.preferredDate, result.rejectionReason });
    }

    private static string RetryCookie(Guid token) => "gearflow-retry-" + token.ToString("N")[..12];

    private bool HasGuestCookie(Guid token)
    {
        if (!Request.Cookies.TryGetValue(RetryCookie(token), out var value)) return false;
        try { return _guestRetry.Unprotect(value) == token.ToString(); }
        catch (CryptographicException) { return false; }
    }

    private static string PhoneDigits(string? phone) =>
        new((phone ?? "").Where(char.IsAsciiDigit).ToArray());

    // Sam link do statusu nie uprawnia do odczytu danych formularza.
    [AllowAnonymous]
    [HttpPost("retry")]
    [EnableRateLimiting("booking-retry")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Task<IActionResult> RetryForm([FromBody] RetryBookingRequest req) =>
        ReadBookingDetails(req, forRetry: true);

    [AllowAnonymous]
    [HttpPost("details")]
    [EnableRateLimiting("booking-retry")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Task<IActionResult> Details([FromBody] RetryBookingRequest req) =>
        ReadBookingDetails(req, forRetry: false);

    private async Task<IActionResult> ReadBookingDetails(RetryBookingRequest req, bool forRetry)
    {
        if (req.Token == Guid.Empty) return NotFound();
        var booking = await _context.Bookings.AsNoTracking()
            .Where(b => b.PublicTrackingToken == req.Token && (!forRetry || b.Status == "Rejected"))
            .Select(b => new
            {
                b.ClientId, b.VehicleId, b.Vehicle.OwnerId,
                b.Status,
                order = b.WorkOrders.OrderBy(o => o.Id)
                    .Select(o => new { o.Id, o.OrderNumber, o.ClientId, o.VehicleId }).FirstOrDefault(),
                b.ContactPhone, b.FaultDescription,
                name = b.Client == null ? b.GuestName : b.Client.FirstName + " " + b.Client.LastName,
                email = b.Client == null ? b.GuestEmail : b.Client.Email,
                categories = b.Categories.OrderBy(c => c.Id).Select(c => new { c.Id, c.Name, c.IsActive }).ToList(),
                vehicle = new
                {
                    b.Vehicle.Brand, b.Vehicle.Model, b.Vehicle.Year, b.Vehicle.FuelType,
                    b.Vehicle.TransmissionType, b.Vehicle.LicensePlate, b.Vehicle.Vin
                }
            }).SingleOrDefaultAsync();
        if (booking == null || booking.OwnerId != booking.ClientId) return NotFound();

        if (booking.ClientId is int owner)
        {
            if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) || id != owner)
                return Unauthorized();
        }
        else if (!HasGuestCookie(req.Token))
        {
            var phone = PhoneDigits(req.Phone);
            if (phone.Length < 9 || phone != PhoneDigits(booking.ContactPhone))
                return StatusCode(StatusCodes.Status403Forbidden);
        }

        var linked = booking.Status == "Confirmed" && booking.order?.VehicleId == booking.VehicleId
            && booking.order.ClientId == booking.ClientId ? booking.order : null;
        if (!forRetry)
            return Ok(new
            {
                booking.vehicle, booking.FaultDescription, booking.ContactPhone,
                orderId = booking.ClientId.HasValue ? linked?.Id : null,
                orderNumber = linked?.OrderNumber,
                booking.name, booking.email,
                services = booking.categories.Select(c => c.Name)
            });

        return Ok(new
        {
            vehicleId = booking.ClientId.HasValue ? (int?)booking.VehicleId : null,
            booking.vehicle, booking.FaultDescription, booking.ContactPhone,
            categoryIds = booking.categories.Where(c => c.IsActive).Select(c => c.Id),
            guestName = booking.ClientId.HasValue ? null : booking.name,
            guestEmail = booking.ClientId.HasValue ? null : booking.email
        });
    }

    private IQueryable<Booking> ActiveBookings(DateTime date) =>
        _context.Bookings.Where(b => b.PreferredDate.Date == date.Date
            && b.Status != "Cancelled" && b.Status != "Rejected");

    // GET: api/Bookings/availability?date=2026-12-02
    [HttpGet("availability")]
    [AllowAnonymous]
    public async Task<ActionResult<object>> GetAvailability([FromQuery] DateTime date)
    {
        var dayBookings = await ActiveBookings(date)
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

        if (await _context.WorkOrders.AnyAsync(w => w.BookingId == id))
            return Conflict(new { message = "Pojazd jest już przyjęty. Edytuj zlecenie." });
        var entry = _context.Entry(booking);
        entry.State = EntityState.Modified;
        entry.Property(b => b.PublicTrackingToken).IsModified = false;
        // Decyzje warsztatu przechodzą przez PATCH z walidacją powodu.
        entry.Property(b => b.Status).IsModified = false;
        entry.Property(b => b.RejectionReason).IsModified = false;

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
    [AllowAnonymous]
    public async Task<ActionResult<object>> PostBooking([FromBody] CreateBookingRequest req)
    {
        int? currentUserId = null;
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (int.TryParse(userIdClaim, out var parsedUserId))
        {
            currentUserId = parsedUserId;
        }

        if (currentUserId == null && (Request.Headers.ContainsKey("Authorization")
            || (Request.Headers["X-GearFlow"] == "web" && Request.Cookies.ContainsKey("gearflow-session"))))
            return Unauthorized();

        if (currentUserId == null && string.IsNullOrWhiteSpace(req.GuestName))
        {
            return BadRequest(new { message = "Podaj imię i nazwisko." });
        }

        if (req.PreferredDate.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday)
        {
            return BadRequest(new { message = "Warsztat jest czynny od poniedziałku do piątku." });
        }

        var hourStr = req.PreferredDate.ToString("HH:mm");
        var dayBookings = await ActiveBookings(req.PreferredDate).Select(b => b.PreferredDate).ToListAsync();

        if (dayBookings.Count >= MaxBookingsPerDay)
        {
            return Conflict(new { message = "Wybrany dzień osiągnął już limit przyjęć. Wybierz kolejną wolną datę." });
        }

        var slotLimit = hourStr == "14:30" ? MaxBookingsLastSlot : MaxBookingsPerSlot;
        var currentInSlot = dayBookings.Count(date => date.ToString("HH:mm") == hourStr);

        if (currentInSlot >= slotLimit)
        {
            return Conflict(new { message = "Na tę godzinę mamy już komplet przyjęć. Wybierz inną godzinę tego dnia." });
        }

        var categories = await _context.ServiceCategories
            .Where(c => req.CategoryIds.Contains(c.Id) && c.IsActive)
            .ToListAsync();

        if (categories.Count == 0)
        {
            return BadRequest(new { message = "Wybierz przynajmniej jedną kategorię usługi." });
        }

        Vehicle vehicle;

        if (req.VehicleId.HasValue)
        {
            if (currentUserId == null) return Unauthorized();
            var existingVehicle = await _context.Vehicles
                .FirstOrDefaultAsync(v => v.Id == req.VehicleId.Value && v.OwnerId == currentUserId);

            if (existingVehicle == null)
            {
                return BadRequest(new { message = "Wybrany pojazd nie należy do Twojego konta." });
            }

            vehicle = existingVehicle;
        }
        else
        {
            var input = new CreateVehicleRequest(req.Brand, req.Model, req.Year, req.FuelType,
                req.TransmissionType, req.LicensePlate, req.Vin);
            if (input.ValidationError() is { } message)
                return BadRequest(new { message });
            vehicle = input.ToVehicle(currentUserId);
        }

        var booking = new Booking
        {
            ClientId = currentUserId,
            Vehicle = vehicle,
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
        await _notifications.OnSubmittedAsync(booking);

        if (currentUserId == null)
        {
            var lifetime = TimeSpan.FromDays(30);
            var token = booking.PublicTrackingToken;
            Response.Cookies.Append(RetryCookie(token), _guestRetry.Protect(token.ToString(), lifetime),
                new CookieOptions
                {
                    HttpOnly = true, Secure = Request.IsHttps, SameSite = SameSiteMode.Strict,
                    Path = "/api/Bookings", MaxAge = lifetime
                });
        }
        return Ok(new
        {
            trackingToken = booking.PublicTrackingToken,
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
        var allowedStatuses = new[] { "Pending", "Confirmed", "Rejected", "Cancelled" };
        if (!allowedStatuses.Contains(req.Status))
        {
            return BadRequest(new { message = "Nieprawidłowy status rezerwacji." });
        }

        await using var transaction = await _context.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        var booking = await _context.Bookings.FindAsync(id);
        if (booking == null)
        {
            return NotFound(new { message = "Nie znaleziono rezerwacji." });
        }
        if (await _context.WorkOrders.AnyAsync(w => w.BookingId == id))
            return Conflict(new { message = "Pojazd jest już przyjęty. Zmień status naprawy." });
        if (req.ExpectedStatus != null && req.ExpectedStatus != booking.Status)
            return Conflict(new { message = "Status rezerwacji się zmienił. Odśwież listę." });

        if (req.Status == "Rejected" && string.IsNullOrWhiteSpace(req.RejectionReason))
            return BadRequest(new { message = "Podaj powód odrzucenia rezerwacji." });

        if (booking.ClientId is int owner && booking.Status != req.Status)
            _context.OrderEvents.Add(new OrderEvent
            {
                BookingId = booking.Id, ClientId = owner, Kind = "Booking",
                Text = req.Status, CreatedAt = DateTime.UtcNow
            });
        booking.Status = req.Status;
        booking.RejectionReason = req.Status == "Rejected" ? req.RejectionReason!.Trim() : null;
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            id = booking.Id,
            status = booking.Status
        });
    }

}

public record TrackBookingRequest(Guid Token);
public record RetryBookingRequest(Guid Token, [MaxLength(40)] string? Phone = null);
public record UpdateBookingStatusRequest([Required] string Status, [MaxLength(500)] string? RejectionReason = null,
    string? ExpectedStatus = null);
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

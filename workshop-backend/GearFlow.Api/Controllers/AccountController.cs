using System.ComponentModel.DataAnnotations;
using System.Net.Mail;
using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using GearFlow.Api.Models;
using GearFlow.Api.Registration;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Controllers;

public record ProfileUpdate(
    [Required, MaxLength(60)] string FirstName,
    [Required, MaxLength(60)] string LastName,
    [Required, RegularExpression(@"^(\+48\s?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$")] string Phone,
    byte[]? Avatar);
public record CredentialUpdate([Required] string CurrentPassword, string? NewEmail = null, string? NewPassword = null);
public record ConfirmUpdate(Guid VerificationId, [Required, RegularExpression(@"^[0-9]{6}$")] string Code);

[ApiController, Route("api/Account"), Authorize(Roles = "Client,Advisor,Admin")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AccountController(GearFlowDbContext db, RegistrationCodes codes) : ControllerBase
{
    private int Id => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : -1;

    [HttpGet]
    public async Task<IActionResult> Profile()
    {
        var profile = await db.Users.Where(u => u.Id == Id)
            .Select(u => new { u.FirstName, u.LastName, u.Email, u.Phone, u.Avatar }).SingleOrDefaultAsync();
        return profile == null ? Unauthorized() : Ok(profile);
    }

    [HttpPut, RequestSizeLimit(100_000)]
    public async Task<IActionResult> Update(ProfileUpdate data)
    {
        // Miniatura zawiera wyłącznie piksele RGBA 128 × 128. Nie przechowujemy plików ani metadanych.
        if (data.Avatar is { Length: not (128 * 128 * 4) })
            return BadRequest(new { message = "Nieprawidłowe zdjęcie." });
        if (data.FirstName.Trim().Length < 2 || !data.FirstName.Any(char.IsLetter) ||
            data.LastName.Trim().Length < 2 || !data.LastName.Any(char.IsLetter))
            return BadRequest(new { message = "Sprawdź imię i nazwisko." });
        var user = await db.Users.FindAsync(Id);
        if (user == null) return Unauthorized();
        user.FirstName = data.FirstName.Trim();
        user.LastName = data.LastName.Trim();
        user.Phone = data.Phone.Trim();
        user.Avatar = data.Avatar;
        return await Save();
    }

    [HttpPost("change"), EnableRateLimiting("registration"), RequestSizeLimit(4096)]
    public async Task<IActionResult> Change(CredentialUpdate data)
    {
        var user = await db.Users.FindAsync(Id);
        if (user == null) return Unauthorized();
        if (Encoding.UTF8.GetByteCount(data.CurrentPassword) > 72 ||
            !BCrypt.Net.BCrypt.Verify(data.CurrentPassword, user.PasswordHash))
            return BadRequest(new { message = "Obecne hasło jest nieprawidłowe." });
        if ((data.NewEmail == null) == (data.NewPassword == null)) return BadRequest();
        string? email = data.NewEmail?.Trim().ToLowerInvariant();
        string? hash = null;
        if (email != null)
        {
            if (email.Length > 100 || !MailAddress.TryCreate(email, out var address) || address.Address != email ||
                !address.Host.Contains('.') || email.Any(c => c > 127 || char.IsWhiteSpace(c)))
                return BadRequest(new { message = "Podaj poprawny adres e-mail." });
            if (await db.Users.AnyAsync(u => u.Email == email))
                return Conflict(new { message = "Ten adres e-mail jest już zajęty." });
        }
        else
        {
            var password = data.NewPassword!;
            if (password == data.CurrentPassword || Encoding.UTF8.GetByteCount(password) > 72 ||
                !Regex.IsMatch(password, @"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$"))
                return BadRequest(new { message = "Wybierz inne hasło zgodne z wymaganiami." });
            hash = BCrypt.Net.BCrypt.HashPassword(password);
        }
        return await Send(new AccountChange(user.Id, user.SessionVersion, email, hash), user.Email);
    }

    private async Task<IActionResult> Send(AccountChange change, string address)
    {
        var (verificationId, throttled) = await codes.SendChangeAsync(change, address, HttpContext.RequestAborted);
        if (throttled) return StatusCode(429, new { message = "Odczekaj minutę przed wysłaniem kolejnego kodu." });
        if (verificationId == null) return StatusCode(503, new { message = "Wysyłka nie powiodła się. Rozpocznij zmianę ponownie." });
        return Accepted(new { verificationId, address });
    }

    [HttpPost("confirm"), EnableRateLimiting("registration-confirm")]
    public async Task<IActionResult> Confirm(ConfirmUpdate data)
    {
        var user = await db.Users.FindAsync(Id);
        if (user == null) return Unauthorized();
        var change = codes.ConsumeChange(user.Id, data.VerificationId, data.Code);
        if (change == null || user.SessionVersion != change.Version)
            return BadRequest(new { message = "Kod jest błędny, wygasł lub przekroczono limit prób." });
        if (change.Email != null)
        {
            if (await db.Users.AnyAsync(u => u.Email == change.Email))
                return Conflict(new { message = "Ten adres e-mail jest już zajęty." });
            if (!change.VerifyNewEmail)
                return await Send(change with { VerifyNewEmail = true }, change.Email);
            user.Email = change.Email;
        }
        else user.PasswordHash = change.PasswordHash!;
        user.SessionVersion = Guid.NewGuid();
        return await Save();
    }

    private async Task<IActionResult> Save()
    {
        try
        {
            await db.SaveChangesAsync();
            return NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "Dane konta uległy zmianie. Zaloguj się ponownie." });
        }
        catch (DbUpdateException ex) when (ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { message = "Ten adres e-mail jest już zajęty." });
        }
    }
}

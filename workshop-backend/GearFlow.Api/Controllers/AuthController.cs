using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BCrypt.Net;
using GearFlow.Api.Models;
using GearFlow.Api.Registration;
using Microsoft.AspNetCore.RateLimiting;
using System.Net.Mail;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.ComponentModel.DataAnnotations;

namespace GearFlow.Api.Controllers;

[Route("api/[controller]")]
[ApiController]
public class AuthController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    private readonly IConfiguration _configuration;
    private readonly RegistrationCodes _codes;

    public AuthController(GearFlowDbContext context, IConfiguration configuration, RegistrationCodes codes)
    {
        _context = context;
        _configuration = configuration;
        _codes = codes;
    }

    // POST: api/Auth/register
    [HttpPost("register")]
    [EnableRateLimiting("registration")]
    public async Task<IActionResult> Register(RegisterDto dto)
    {
        if (!string.IsNullOrEmpty(dto.Website))
            return BadRequest(new { message = "Nie udało się rozpocząć rejestracji." });

        var email = dto.Email.Trim().ToLowerInvariant();
        if (await _context.Users.AnyAsync(u => u.Email == email))
        {
            return BadRequest(new { message = "Użytkownik o podanym adresie e-mail już istnieje." });
        }

        var user = new User
        {
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            FirstName = dto.FirstName.Trim(),
            LastName = dto.LastName.Trim(),
            Phone = dto.Phone.Trim(),
            Role = "Client"
        };

        var (id, throttled) = await _codes.SendAsync(user, HttpContext.RequestAborted);
        if (throttled)
            return StatusCode(429, new { message = "Odczekaj minutę przed wysłaniem kolejnego kodu." });
        if (id == null)
            return StatusCode(503, new { message = "Nie udało się wysłać kodu. Spróbuj ponownie później." });
        return Accepted(new { verificationId = id });
    }

    [HttpPost("register/confirm")]
    [EnableRateLimiting("registration-confirm")]
    public async Task<IActionResult> ConfirmRegistration(ConfirmRegistrationDto dto)
    {
        var user = _codes.Consume(dto.Email.Trim().ToLowerInvariant(), dto.VerificationId, dto.Code);
        if (user == null)
            return BadRequest(new { message = "Kod jest błędny, wygasł lub przekroczono limit prób. Możesz poprosić o nowy kod." });
        if (await _context.Users.AnyAsync(u => u.Email == user.Email))
            return Conflict(new { message = "Konto już istnieje. Zaloguj się." });
        user.CreatedAt = DateTime.UtcNow;
        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Konto zostało utworzone.",
            userId = user.Id,
            email = user.Email,
            role = user.Role
        });
    }

    // POST: api/Auth/login
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginDto dto)
    {
        var email = dto.Email.Trim().ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);

        if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Nieprawidłowy e-mail lub hasło." });
        }

        var token = GenerateJwtToken(user);

        if (Request.Headers["X-GearFlow"] == "web")
        {
            Response.Cookies.Append("gearflow-session", token, SessionOptions());
            return NoContent();
        }

        return Ok(new
        {
            token,
            user = new
            {
                user.Id,
                user.Email,
                user.FirstName,
                user.LastName,
                user.Phone,
                user.Role
            }
        });
    }

    private CookieOptions SessionOptions() => new()
    {
        HttpOnly = true,
        Secure = Request.IsHttps,
        SameSite = SameSiteMode.Strict,
        Path = "/api",
        MaxAge = TimeSpan.FromDays(7)
    };

    [HttpPost("logout")]
    public IActionResult Logout()
    {
        if (Request.Headers["X-GearFlow"] != "web") return BadRequest();
        Response.Cookies.Delete("gearflow-session", SessionOptions());
        return NoContent();
    }

    private string GenerateJwtToken(User user)
    {
        var jwtKey = _configuration["Jwt:Key"]!;
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim("session_version", user.SessionVersion?.ToString() ?? ""),
            new Claim("fullName", $"{user.FirstName} {user.LastName}")
        };

        var token = new JwtSecurityToken(
            issuer: _configuration["Jwt:Issuer"],
            audience: _configuration["Jwt:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddDays(7),
            signingCredentials: credentials
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public record ConfirmRegistrationDto(
    [Required, EmailAddress, MaxLength(100)] string Email,
    Guid VerificationId,
    [Required, RegularExpression(@"^[0-9]{6}$", ErrorMessage = "Wpisz sześć cyfr kodu.")] string Code);

public class RegisterDto : IValidatableObject
{
    [Required(ErrorMessage = "Adres e-mail jest wymagany.")]
    [EmailAddress(ErrorMessage = "Nieprawidłowy format adresu e-mail (brak znaku @ lub domeny).")]
    [MaxLength(100, ErrorMessage = "E-mail może mieć maksymalnie 100 znaków.")]
    public string Email { get; set; } = null!;

    [Required(ErrorMessage = "Hasło jest wymagane.")]
    [MinLength(8, ErrorMessage = "Hasło musi mieć minimum 8 znaków.")]
    [RegularExpression(@"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$",
        ErrorMessage = "Hasło musi zawierać co najmniej jedną małą literę, jedną wielką literę oraz jedną cyfrę.")]
    public string Password { get; set; } = null!;

    [Required(ErrorMessage = "Powtórz hasło.")]
    [Compare(nameof(Password), ErrorMessage = "Hasła muszą być identyczne.")]
    public string ConfirmPassword { get; set; } = null!;

    public string? Website { get; set; }

    [Required(ErrorMessage = "Imię jest wymagane.")]
    [MinLength(2, ErrorMessage = "Imię musi mieć co najmniej 2 znaki.")]
    [MaxLength(60)]
    public string FirstName { get; set; } = null!;

    [Required(ErrorMessage = "Nazwisko jest wymagane.")]
    [MinLength(2, ErrorMessage = "Nazwisko musi mieć co najmniej 2 znaki.")]
    [MaxLength(60)]
    public string LastName { get; set; } = null!;

    [Required(ErrorMessage = "Numer telefonu jest wymagany.")]
    [RegularExpression(@"^(\+48\s?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$",
        ErrorMessage = "Podaj poprawny 9-cyfrowy numer telefonu (np. 500600700 lub +48 500 600 700).")]
    public string Phone { get; set; } = null!;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (!MailAddress.TryCreate(Email, out var address) || address.Address != Email
            || !address.Host.Contains('.') || Email.Any(c => c > 127 || char.IsWhiteSpace(c)))
            yield return new ValidationResult("Podaj poprawny adres e-mail.", [nameof(Email)]);
        if (FirstName.Trim().Length < 2 || !FirstName.Any(char.IsLetter))
            yield return new ValidationResult("Podaj poprawne imię.", [nameof(FirstName)]);
        if (LastName.Trim().Length < 2 || !LastName.Any(char.IsLetter))
            yield return new ValidationResult("Podaj poprawne nazwisko.", [nameof(LastName)]);
        if (Encoding.UTF8.GetByteCount(Password) > 72)
            yield return new ValidationResult("Hasło jest zbyt długie (maks. 72 bajty UTF-8).", [nameof(Password)]);
    }
}

public class LoginDto
{
    [Required(ErrorMessage = "Podaj adres e-mail.")]
    [EmailAddress(ErrorMessage = "Nieprawidłowy format adresu e-mail.")]
    public string Email { get; set; } = null!;

    [Required(ErrorMessage = "Podaj hasło.")]
    public string Password { get; set; } = null!;
}

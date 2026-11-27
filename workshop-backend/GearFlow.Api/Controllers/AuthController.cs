using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BCrypt.Net;
using GearFlow.Api.Models;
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

    public AuthController(GearFlowDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    // POST: api/Auth/register
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterDto dto)
    {
        if (await _context.Users.AnyAsync(u => u.Email == dto.Email))
        {
            return BadRequest(new { message = "Użytkownik o podanym adresie e-mail już istnieje." });
        }

        // Domyślnie rejestrujemy jako Client, chyba że podano inną rolę przy testach
        var allowedRoles = new[] { "Client", "Mechanic", "Advisor", "Admin" };
        var role = allowedRoles.Contains(dto.Role) ? dto.Role! : "Client";

        var user = new User
        {
            Email = dto.Email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            FirstName = dto.FirstName,
            LastName = dto.LastName,
            Phone = dto.Phone,
            Role = role,
            CreatedAt = DateTime.UtcNow
        };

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
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == dto.Email);

        if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Nieprawidłowy e-mail lub hasło." });
        }

        var token = GenerateJwtToken(user);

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

public class RegisterDto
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

    public string? Role { get; set; } = "Client";
}

public class LoginDto
{
    [Required(ErrorMessage = "Podaj adres e-mail.")]
    [EmailAddress(ErrorMessage = "Nieprawidłowy format adresu e-mail.")]
    public string Email { get; set; } = null!;

    [Required(ErrorMessage = "Podaj hasło.")]
    public string Password { get; set; } = null!;
}
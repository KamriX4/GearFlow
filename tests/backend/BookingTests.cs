using GearFlow.Api.Controllers;
using GearFlow.Api.Models;
using GearFlow.Api.Registration;
using Microsoft.Extensions.Caching.Memory;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using System.Security.Claims;
using Microsoft.Extensions.Configuration;
using Xunit;

public sealed class BookingTests : IDisposable
{
    private readonly GearFlowDbContext db = new(new DbContextOptionsBuilder<GearFlowDbContext>()
        .UseSqlite("Data Source=:memory:").Options);
    private readonly BookingsController api;
    private static readonly DateTime Monday = new(2030, 1, 7);

    public BookingTests()
    {
        db.Database.OpenConnection();
        db.Database.EnsureCreated();
        db.ServiceCategories.Add(new ServiceCategory { Id = 1, Name = "Test", Slug = "test" });
        db.SaveChanges();
        api = new BookingsController(db) {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };
    }

    private async Task<IActionResult> Book(int hour, int minute = 0, int day = 0) =>
        (await api.PostBooking(new CreateBookingRequest(null, "Auto", "Test", null,
            null, null, null, null, Monday.AddDays(day).AddHours(hour).AddMinutes(minute),
            "Test serwisu", "000000000", "Test", null, [1]))).Result!;

    private async Task<JsonElement> Availability() =>
        JsonSerializer.SerializeToElement(Assert.IsType<OkObjectResult>(
            (await api.GetAvailability(Monday)).Result).Value);

    [Theory]
    [InlineData(8, 0, 2, "08:00")]
    [InlineData(14, 30, 1, "14:30")]
    public async Task SlotLimitAndCancellation(int hour, int minute, int limit, string label)
    {
        for (int i = 0; i < limit; i++)
            Assert.IsType<OkObjectResult>(await Book(hour, minute));
        Assert.IsType<ConflictObjectResult>(await Book(hour, minute));
        Assert.Equal(label, (await Availability()).GetProperty("fullSlots")[0].GetString());
        Assert.IsType<OkObjectResult>(await api.UpdateBookingStatus(db.Bookings.First().Id, new("Cancelled")));
        Assert.Equal(0, (await Availability()).GetProperty("fullSlots").GetArrayLength());
        Assert.IsType<OkObjectResult>(await Book(hour, minute));
    }

    [Fact]
    public async Task FiveBookingsBlockOnlyTheirDay()
    {
        foreach (var hour in new[] { 8, 8, 11, 11, 14 })
            Assert.IsType<OkObjectResult>(await Book(hour, hour == 14 ? 30 : 0));
        Assert.IsType<ConflictObjectResult>(await Book(9, 30));
        var result = await Availability();
        Assert.True(result.GetProperty("isDayFull").GetBoolean());
        Assert.Equal(0, result.GetProperty("remainingDaily").GetInt32());
        Assert.IsType<OkObjectResult>(await Book(9, 30, 1));
    }

    [Theory]
    [InlineData(5)]
    [InlineData(6)]
    public async Task WeekendIsRejectedBeforeInsert(int day)
    {
        Assert.IsType<BadRequestObjectResult>(await Book(8, day: day));
        Assert.Empty(db.Vehicles);
        Assert.Empty(db.Bookings);
    }

    private static JsonElement Json(IActionResult result) =>
        JsonSerializer.SerializeToElement(Assert.IsType<OkObjectResult>(result).Value, JsonSerializerOptions.Web);

    [Fact]
    public async Task PrivateLinkTracksDecisionWithoutExposingClientOrSequentialId()
    {
        var first = Json(await Book(14, 30));
        Assert.False(first.TryGetProperty("id", out _));
        var token = first.GetProperty("trackingToken").GetGuid();
        Assert.NotEqual(Guid.Empty, token);
        Assert.NotEqual(token, Json(await Book(8)).GetProperty("trackingToken").GetGuid());
        db.ChangeTracker.Clear();
        Assert.IsType<NotFoundResult>(await api.Track(new(Guid.NewGuid())));
        Assert.IsType<NotFoundResult>(await api.Track(new(Guid.Empty)));
        var pending = Json(await api.Track(new(token)));
        Assert.Equal("Pending", pending.GetProperty("status").GetString());
        Assert.Equal(3, pending.EnumerateObject().Count());
        Assert.Equal(Monday.AddHours(14.5), pending.GetProperty("preferredDate").GetDateTime());
        var id = db.Bookings.Single(b => b.PublicTrackingToken == token).Id;
        Assert.IsType<BadRequestObjectResult>(await api.UpdateBookingStatus(id, new("Rejected", "  ")));
        Assert.IsType<OkObjectResult>(await api.UpdateBookingStatus(id, new("Rejected", " Brak części ")));
        var rejected = Json(await api.Track(new(token)));
        Assert.Equal("Rejected", rejected.GetProperty("status").GetString());
        Assert.Equal("Brak części", rejected.GetProperty("rejectionReason").GetString());
        Assert.Empty((await Availability()).GetProperty("fullSlots").EnumerateArray());
        Assert.IsType<OkObjectResult>(await api.UpdateBookingStatus(id, new("Confirmed")));
        var confirmed = Json(await api.Track(new(token)));
        Assert.Equal("Confirmed", confirmed.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, confirmed.GetProperty("rejectionReason").ValueKind);
    }

    [Fact]
    public async Task ClientAddsOwnVehicleWithoutBookingAndReusesItLater()
    {
        var panel = new ClientController(db) { ControllerContext = api.ControllerContext };
        var input = new CreateVehicleRequest(" Audi ", "Q3", 2018, "Diesel", "Manualna", " gka 12345 ", "abcdefghijkl12345");
        Assert.IsType<UnauthorizedResult>(await panel.AddVehicle(input));
        var owner = new User
        {
            Email = "car@example.org", Role = "Client", FirstName = "Jan", LastName = "Test",
            PasswordHash = "test", Phone = "000000000"
        };
        db.Users.Add(owner);
        await db.SaveChangesAsync();
        api.HttpContext.User = new ClaimsPrincipal(
            new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, owner.Id.ToString())], "test"));
        Assert.IsType<BadRequestObjectResult>(await panel.AddVehicle(input with { Brand = " " }));
        Assert.IsType<BadRequestObjectResult>(await panel.AddVehicle(input with { Vin = "123" }));
        Assert.IsType<BadRequestObjectResult>(await panel.AddVehicle(input with { Year = 1900 }));
        Assert.Empty(db.Vehicles);
        var result = Json(await panel.AddVehicle(input));
        db.ChangeTracker.Clear();
        var vehicle = Assert.Single(db.Vehicles);
        Assert.Equal(owner.Id, vehicle.OwnerId);
        Assert.Equal("Audi", vehicle.Brand);
        Assert.Equal("GKA 12345", vehicle.LicensePlate);
        Assert.Equal("ABCDEFGHIJKL12345", vehicle.Vin);
        Assert.Equal(vehicle.Id, result.GetProperty("id").GetInt32());
        Assert.Single(Json(await panel.Profile()).GetProperty("vehicles").EnumerateArray());
        Assert.Empty(db.Bookings);
        var visit = await api.PostBooking(new CreateBookingRequest(vehicle.Id, null, null,
            null, null, null, null, null, Monday.AddHours(11), "Test serwisu", "000000000", null, null, [1]));
        Assert.IsType<OkObjectResult>(visit.Result);
        Assert.Equal(vehicle.Id, Assert.Single(db.Bookings).VehicleId);
        Assert.Single(db.Vehicles);
    }

    [Fact]
    public async Task AccountShowsOnlyOwnedVehiclesOrdersAndBookings()
    {
        User Client(string email) => new()
        {
            Email = email, Role = "Client", FirstName = "Jan", LastName = "Test",
            PasswordHash = "test", Phone = "000000000"
        };
        var owner = Client("owner@example.org");
        var other = Client("other@example.org");
        db.Users.AddRange(owner, other);
        await db.SaveChangesAsync();
        void SignIn(User client) => api.HttpContext.User = new ClaimsPrincipal(
            new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, client.Id.ToString())], "test"));
        var panel = new ClientController(db) { ControllerContext = api.ControllerContext };
        await Book(8);
        var guestVehicle = db.Vehicles.Single();
        async Task<IActionResult> Reuse(int id) => (await api.PostBooking(new CreateBookingRequest(
            id, null, null, null, null, null, null, null, Monday.AddHours(11),
            "Test serwisu", "000000000", "Test", null, [1]))).Result!;
        Assert.IsType<UnauthorizedResult>(await Reuse(guestVehicle.Id));
        SignIn(owner);
        var token = Json(await Book(9)).GetProperty("trackingToken").GetGuid();
        var vehicle = db.Vehicles.Single(v => v.OwnerId == owner.Id);
        db.WorkOrders.Add(new WorkOrder
        {
            ClientId = owner.Id, AdvisorId = other.Id, VehicleId = vehicle.Id, OrderNumber = "ZL/1",
            Status = "Received", EstimateStatus = "Draft", PublicTrackingToken = Guid.NewGuid()
        });
        await db.SaveChangesAsync();
        Assert.IsType<OkObjectResult>(await Reuse(vehicle.Id));
        Assert.Single(Json(await panel.Profile()).GetProperty("vehicles").EnumerateArray());
        var history = Json(await panel.History());
        Assert.Single(history.GetProperty("orders").EnumerateArray());
        var bookings = history.GetProperty("bookings").EnumerateArray().ToArray();
        Assert.Equal(2, bookings.Length);
        Assert.Contains(bookings, b => b.GetProperty("trackingToken").GetGuid() == token);
        SignIn(other);
        Assert.IsType<BadRequestObjectResult>(await Reuse(vehicle.Id));
        Assert.Empty(Json(await panel.Profile()).GetProperty("vehicles").EnumerateArray());
        var empty = Json(await panel.History());
        Assert.Empty(empty.GetProperty("bookings").EnumerateArray());
        Assert.Empty(empty.GetProperty("orders").EnumerateArray());
    }

    private sealed class Mailbox : IRegistrationMailer
    {
        public string? Code { get; private set; }
        public bool Available { get; set; } = true;
        public Task<bool> SendAsync(string address, string code, CancellationToken cancellation)
        {
            Code = Available ? code : null;
            return Task.FromResult(Available);
        }
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task MissingSmtpBlocksRegistrationWithoutCreatingAccount()
    {
        var config = new ConfigurationBuilder().Build();
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var mail = new SmtpRegistrationMailer(config,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<SmtpRegistrationMailer>.Instance);
        var auth = new AuthController(db, config, new RegistrationCodes(cache, TimeProvider.System, mail))
            { ControllerContext = api.ControllerContext };
        var result = await auth.Register(new RegisterDto
        {
            Email = "test@example.org", FirstName = "Jan", LastName = "Test",
            Phone = "500600700", Password = "Testowe123", ConfirmPassword = "Testowe123"
        });
        Assert.Equal(503, Assert.IsType<ObjectResult>(result).StatusCode);
        Assert.Empty(db.Users);
    }

    [Fact]
    public async Task RegistrationCodesExpireAreSingleUseAndLimitRetries()
    {
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var mail = new Mailbox { Available = false };
        var clock = new Clock();
        var codes = new RegistrationCodes(cache, clock, mail);
        var user = new User { Email = "test@example.org" };
        Assert.Null((await codes.SendAsync(user, default)).Id);
        mail.Available = true;
        var first = (await codes.SendAsync(user, default)).Id!.Value;
        Assert.True((await codes.SendAsync(user, default)).Throttled);
        var code = mail.Code!;
        Assert.Null(codes.Consume("other@example.org", first, code));
        for (var i = 0; i < 5; i++)
            Assert.Null(codes.Consume(user.Email, first, "wrong"));
        Assert.Null(codes.Consume(user.Email, first, code));
        clock.Now = clock.Now.AddMinutes(1);
        var second = (await codes.SendAsync(user, default)).Id!.Value;
        clock.Now = clock.Now.AddMinutes(10);
        Assert.Null(codes.Consume(user.Email, second, mail.Code!));
        var third = (await codes.SendAsync(user, default)).Id!.Value;
        Assert.Null(codes.Consume(user.Email, second, mail.Code!));
        Assert.Same(user, codes.Consume(user.Email, third, mail.Code!));
        Assert.Null(codes.Consume(user.Email, third, mail.Code!));
    }

    [Theory]
    [InlineData("FirstName", "  ")]
    [InlineData("LastName", "123")]
    [InlineData("Phone", "123")]
    [InlineData("Email", "ala@localhost")]
    [InlineData("Password", "")]
    [InlineData("ConfirmPassword", "")]
    [InlineData("ConfirmPassword", "InneHaslo1")]
    public void RegistrationRejectsInvalidFields(string field, string value)
    {
        var dto = new RegisterDto { Email = "test@example.org", FirstName = "Jan", LastName = "Test",
            Phone = "500600700", Password = "Testowe123", ConfirmPassword = "Testowe123" };
        typeof(RegisterDto).GetProperty(field)!.SetValue(dto, value);
        var errors = new List<ValidationResult>();
        Assert.False(Validator.TryValidateObject(dto, new ValidationContext(dto), errors, true));
        Assert.Contains(errors, error => error.MemberNames.Contains(field));
    }

    [Fact]
    public async Task WebRegistrationAlwaysCreatesClientAndSessionUsesHttpOnlyCookie()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Key"] = Guid.NewGuid().ToString("N"),
            ["Jwt:Issuer"] = "tests",
            ["Jwt:Audience"] = "tests"
        }).Build();
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var mail = new Mailbox();
        var auth = new AuthController(db, config, new RegistrationCodes(cache, TimeProvider.System, mail))
            { ControllerContext = api.ControllerContext };
        var registration = JsonSerializer.Deserialize<RegisterDto>("""
            {"email":"user@example.org","phone":"500600700","password":"Testowe123",
             "confirmPassword":"Testowe123","firstName":"Ala","lastName":"Testowa","role":"Admin"}
            """, JsonSerializerOptions.Web)!;
        registration.Website = "bot";
        Assert.IsType<BadRequestObjectResult>(await auth.Register(registration));
        Assert.Null(mail.Code);
        registration.Website = null;
        var accepted = Assert.IsType<AcceptedResult>(await auth.Register(registration));
        var id = JsonSerializer.SerializeToElement(accepted.Value).GetProperty("verificationId").GetGuid();
        Assert.Matches("^[0-9]{6}$", mail.Code!);
        Assert.Empty(db.Users);
        Assert.IsType<UnauthorizedObjectResult>(await auth.Login(new LoginDto
            { Email = registration.Email, Password = registration.Password }));
        var confirmation = new ConfirmRegistrationDto(registration.Email, id, mail.Code!);
        Assert.IsType<OkObjectResult>(await auth.ConfirmRegistration(confirmation));
        Assert.IsType<BadRequestObjectResult>(await auth.ConfirmRegistration(confirmation));
        Assert.Equal("Client", db.Users.Single().Role);
        auth.Request.Scheme = "https";
        auth.Request.Headers["X-GearFlow"] = "web";
        Assert.IsType<NoContentResult>(await auth.Login(new LoginDto
        {
            Email = registration.Email, Password = registration.Password
        }));
        var cookie = Assert.Single(auth.Response.GetTypedHeaders().SetCookie);
        Assert.Equal("gearflow-session", cookie.Name.ToString());
        Assert.True(cookie.HttpOnly && cookie.Secure);
        Assert.Equal("Strict", cookie.SameSite.ToString());
        auth.Response.Headers.Clear();
        Assert.IsType<NoContentResult>(auth.Logout());
        var expired = Assert.Single(auth.Response.GetTypedHeaders().SetCookie);
        Assert.Equal(cookie.Name, expired.Name);
        Assert.Equal(cookie.Path, expired.Path);
        Assert.True(expired.Expires < DateTimeOffset.UtcNow);
    }

    public void Dispose() => db.Dispose();
}

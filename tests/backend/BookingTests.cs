using GearFlow.Api.Controllers;
using GearFlow.Api.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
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

    public void Dispose() => db.Dispose();
}

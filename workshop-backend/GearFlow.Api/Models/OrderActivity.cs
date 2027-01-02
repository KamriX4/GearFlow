using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Models;

// Tylko zdarzenia przeznaczone dla klienta. Notatki wewnętrzne pozostają w OrderComments.
[Index(nameof(ClientId), nameof(Id))]
public sealed class OrderEvent
{
    public int Id { get; set; }
    public int ClientId { get; set; }
    public int? WorkOrderId { get; set; }
    public WorkOrder? WorkOrder { get; set; }
    public int? BookingId { get; set; }
    public Booking? Booking { get; set; }
    [MaxLength(30)] public required string Kind { get; set; }
    [MaxLength(1000)] public required string Text { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ReadAt { get; set; }

    public static void Record(GearFlowDbContext db, WorkOrder order, string kind, string text, DateTime now)
    {
        if (order.ClientId is not int owner) return;
        db.OrderEvents.Add(new OrderEvent
        {
            ClientId = owner, WorkOrder = order, Kind = kind, Text = text, CreatedAt = now,
            ReadAt = kind is "Client" or "Accepted" or "Declined" ? now : null
        });
    }
}

// Opublikowana wersja jest niezależna od późniejszych zmian roboczych pozycji EstimateItems.
[Index(nameof(WorkOrderId), nameof(Version), IsUnique = true)]
public sealed class OrderEstimate
{
    public int Id { get; set; }
    public int WorkOrderId { get; set; }
    public WorkOrder WorkOrder { get; set; } = null!;
    public int ClientId { get; set; }
    public int AdvisorId { get; set; }
    public int Version { get; set; }
    public DateTime PublishedAt { get; set; }
    public DateTime? DecidedAt { get; set; }
    [ConcurrencyCheck, MaxLength(20)] public string Status { get; set; } = "Pending";
    public required string LinesJson { get; set; }
    [MaxLength(1000)] public string? Note { get; set; }
}

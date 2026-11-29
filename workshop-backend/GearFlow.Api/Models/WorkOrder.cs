using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class WorkOrder
{
    public int Id { get; set; }

    public string OrderNumber { get; set; } = null!;

    public Guid PublicTrackingToken { get; set; }

    public int? BookingId { get; set; }

    public int VehicleId { get; set; }

    public int? ClientId { get; set; }

    public int AdvisorId { get; set; }

    public int? MechanicId { get; set; }

    public int? ServiceCategoryId { get; set; }

    public string? GuestPhone { get; set; }

    public string Status { get; set; } = null!;

    public int IntakeMileage { get; set; }

    public int? ReleaseMileage { get; set; }

    public string? ClientFaultDescription { get; set; }

    public string? MechanicDiagnosis { get; set; }

    public string? PartsToReplaceNote { get; set; }

    public string? WorkSummary { get; set; }

    public string EstimateStatus { get; set; } = null!;

    public int WorkTimeMinutes { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? CompletedAt { get; set; }

    [JsonIgnore]
    public virtual User Advisor { get; set; } = null!;

    [JsonIgnore]
    public virtual Booking? Booking { get; set; }

    [JsonIgnore]
    public virtual User? Client { get; set; }

    [JsonIgnore]
    public virtual ICollection<EstimateItem> EstimateItems { get; set; } = new List<EstimateItem>();

    [JsonIgnore]
    public virtual User? Mechanic { get; set; }

    [JsonIgnore]
    public virtual ICollection<NotificationLog> NotificationLogs { get; set; } = new List<NotificationLog>();

    [JsonIgnore]
    public virtual ICollection<OrderComment> OrderComments { get; set; } = new List<OrderComment>();

    [JsonIgnore]
    public virtual ServiceCategory? ServiceCategory { get; set; }

    [JsonIgnore]
    public virtual Vehicle Vehicle { get; set; } = null!;
}

using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class Booking
{
    public int Id { get; set; }

    public int? ClientId { get; set; }

    public int VehicleId { get; set; }

    public DateTime PreferredDate { get; set; }

    public string FaultDescription { get; set; } = null!;

    public string ContactPhone { get; set; } = null!;

    public string? GuestName { get; set; }

    public string? GuestEmail { get; set; }

    public string Status { get; set; } = null!;

    [JsonIgnore]
    public Guid PublicTrackingToken { get; set; } = Guid.NewGuid();

    public string? RejectionReason { get; set; }

    public DateTime CreatedAt { get; set; }

    [JsonIgnore]
    public virtual User? Client { get; set; }

    [JsonIgnore]
    public virtual Vehicle Vehicle { get; set; } = null!;

    [JsonIgnore]
    public virtual ICollection<ServiceCategory> Categories { get; set; } = new List<ServiceCategory>();

    [JsonIgnore]
    public virtual ICollection<WorkOrder> WorkOrders { get; set; } = new List<WorkOrder>();
}

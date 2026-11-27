using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class Service
{
    public int Id { get; set; }

    public string? Category { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public decimal? EstimatedPrice { get; set; }

    public int DefaultVatRate { get; set; }

    public int? EstimatedDurationMinutes { get; set; }

    public bool IsActive { get; set; }

    [JsonIgnore]
    public virtual ICollection<Booking> Bookings { get; set; } = new List<Booking>();
}

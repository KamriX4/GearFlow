using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class Vehicle
{
    public int Id { get; set; }

    public int? OwnerId { get; set; }

    public string Brand { get; set; } = null!;

    public string Model { get; set; } = null!;

    public int? Year { get; set; }

    public string? FuelType { get; set; }

    public string? TransmissionType { get; set; }

    public string LicensePlate { get; set; } = null!;

    public string? Vin { get; set; }

    public string? EngineCode { get; set; }

    public int? Mileage { get; set; }

    public DateOnly? TechnicalInspectionDate { get; set; }

    public DateOnly? InsuranceExpiryDate { get; set; }

    public int? NextOilChangeMileage { get; set; }

    [JsonIgnore]
    public virtual ICollection<Booking> Bookings { get; set; } = new List<Booking>();

    [JsonIgnore]
    public virtual User? Owner { get; set; }

    [JsonIgnore]
    public virtual ICollection<WorkOrder> WorkOrders { get; set; } = new List<WorkOrder>();
}

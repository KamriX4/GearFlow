using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class EstimateItem
{
    public int Id { get; set; }

    public int WorkOrderId { get; set; }

    public int? ServiceId { get; set; }

    public string ItemType { get; set; } = null!;

    public string Name { get; set; } = null!;

    public decimal Quantity { get; set; }

    public decimal UnitPriceNet { get; set; }

    public int VatRate { get; set; }

    public decimal TotalGross { get; set; }

    [JsonIgnore]
    public virtual Service? Service { get; set; }

    [JsonIgnore]
    public virtual WorkOrder WorkOrder { get; set; } = null!;
}

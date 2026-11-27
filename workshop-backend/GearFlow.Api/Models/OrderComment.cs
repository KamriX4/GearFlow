using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class OrderComment
{
    public int Id { get; set; }

    public int WorkOrderId { get; set; }

    public int AuthorId { get; set; }

    public string Content { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    [JsonIgnore]
    public virtual User Author { get; set; } = null!;

    [JsonIgnore]
    public virtual WorkOrder WorkOrder { get; set; } = null!;
}

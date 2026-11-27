using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class NotificationLog
{
    public int Id { get; set; }

    public int WorkOrderId { get; set; }

    public string Channel { get; set; } = null!;

    public string Recipient { get; set; } = null!;

    public string Subject { get; set; } = null!;

    public DateTime SentAt { get; set; }

    public bool IsSuccess { get; set; }

    [JsonIgnore]
    public virtual WorkOrder WorkOrder { get; set; } = null!;
}

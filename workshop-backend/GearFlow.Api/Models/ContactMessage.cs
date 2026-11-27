using System;
using System.Collections.Generic;

namespace GearFlow.Api.Models;

public partial class ContactMessage
{
    public int Id { get; set; }

    public string SenderName { get; set; } = null!;

    public string SenderEmail { get; set; } = null!;

    public string? SenderPhone { get; set; }

    public string Message { get; set; } = null!;

    public DateTime CreatedAt { get; set; }
}

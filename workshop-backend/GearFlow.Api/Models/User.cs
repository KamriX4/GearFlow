using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace GearFlow.Api.Models;

public partial class User
{
    public int Id { get; set; }

    public string Email { get; set; } = null!;

    public string PasswordHash { get; set; } = null!;

    [JsonIgnore]
    public byte[]? Avatar { get; set; }

    [JsonIgnore, System.ComponentModel.DataAnnotations.ConcurrencyCheck]
    public Guid? SessionVersion { get; set; }

    public string FirstName { get; set; } = null!;

    public string LastName { get; set; } = null!;

    public string Phone { get; set; } = null!;

    public string Role { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    [JsonIgnore]
    public virtual ICollection<Booking> Bookings { get; set; } = new List<Booking>();

    [JsonIgnore]
    public virtual ICollection<OrderComment> OrderComments { get; set; } = new List<OrderComment>();

    [JsonIgnore]
    public virtual ICollection<Vehicle> Vehicles { get; set; } = new List<Vehicle>();

    [JsonIgnore]
    public virtual ICollection<WorkOrder> WorkOrderAdvisors { get; set; } = new List<WorkOrder>();

    [JsonIgnore]
    public virtual ICollection<WorkOrder> WorkOrderClients { get; set; } = new List<WorkOrder>();

    [JsonIgnore]
    public virtual ICollection<WorkOrder> WorkOrderMechanics { get; set; } = new List<WorkOrder>();
}

using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Models;

public partial class GearFlowDbContext : DbContext
{
    public GearFlowDbContext()
    {
    }

    public GearFlowDbContext(DbContextOptions<GearFlowDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<Booking> Bookings { get; set; }

    public virtual DbSet<ContactMessage> ContactMessages { get; set; }

    public virtual DbSet<EstimateItem> EstimateItems { get; set; }

    public virtual DbSet<NotificationLog> NotificationLogs { get; set; }

    public virtual DbSet<OrderComment> OrderComments { get; set; }

    public virtual DbSet<Service> Services { get; set; }

    public virtual DbSet<ServiceCategory> ServiceCategories { get; set; }

    public virtual DbSet<User> Users { get; set; }

    public virtual DbSet<Vehicle> Vehicles { get; set; }

    public virtual DbSet<WorkOrder> WorkOrders { get; set; }
    public DbSet<OrderEvent> OrderEvents => Set<OrderEvent>();
    public DbSet<OrderEstimate> OrderEstimates => Set<OrderEstimate>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<OrderEstimate>().HasOne(e => e.WorkOrder)
            .WithMany().HasForeignKey(e => e.WorkOrderId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<OrderEvent>().HasOne(e => e.WorkOrder)
            .WithMany().HasForeignKey(e => e.WorkOrderId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<OrderEvent>().HasOne(e => e.Booking)
            .WithMany().HasForeignKey(e => e.BookingId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<Booking>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__Bookings__3214EC074DA4E2ED");

            entity.HasIndex(e => e.PublicTrackingToken).IsUnique();
            entity.Property(e => e.RejectionReason).HasMaxLength(500);

            entity.Property(e => e.ContactPhone)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.FaultDescription).HasMaxLength(1000);
            entity.Property(e => e.GuestEmail)
                .HasMaxLength(100)
                .IsUnicode(false);
            entity.Property(e => e.GuestName).HasMaxLength(100);
            entity.Property(e => e.Status)
                .HasMaxLength(25)
                .IsUnicode(false);

            entity.HasOne(d => d.Client).WithMany(p => p.Bookings)
                .HasForeignKey(d => d.ClientId)
                .HasConstraintName("FK__Bookings__Client__4E88ABD4");

            entity.HasOne(d => d.Vehicle).WithMany(p => p.Bookings)
                .HasForeignKey(d => d.VehicleId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__Bookings__Vehicl__4F7CD00D");

            entity.HasMany(d => d.Categories).WithMany(p => p.Bookings)
                .UsingEntity<Dictionary<string, object>>(
                    "BookingCategories",
                    r => r.HasOne<ServiceCategory>()
                        .WithMany()
                        .HasForeignKey("ServiceCategoryId")
                        .OnDelete(DeleteBehavior.ClientSetNull),
                    l => l.HasOne<Booking>()
                        .WithMany()
                        .HasForeignKey("BookingId")
                        .OnDelete(DeleteBehavior.Cascade),
                    j =>
                    {
                        j.HasKey("BookingId", "ServiceCategoryId");
                        j.ToTable("BookingCategories");
                    });
        });

        modelBuilder.Entity<ContactMessage>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__ContactM__3214EC074B7B2D44");

            entity.Property(e => e.Message).HasMaxLength(1000);
            entity.Property(e => e.SenderEmail)
                .HasMaxLength(100)
                .IsUnicode(false);
            entity.Property(e => e.SenderName).HasMaxLength(100);
            entity.Property(e => e.SenderPhone)
                .HasMaxLength(20)
                .IsUnicode(false);
        });

        modelBuilder.Entity<EstimateItem>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__Estimate__3214EC07F63C6736");

            entity.Property(e => e.ItemType)
                .HasMaxLength(15)
                .IsUnicode(false);
            entity.Property(e => e.Name).HasMaxLength(250);
            entity.Property(e => e.Quantity).HasColumnType("decimal(10, 2)");
            entity.Property(e => e.TotalGross).HasColumnType("decimal(10, 2)");
            entity.Property(e => e.UnitPriceNet).HasColumnType("decimal(10, 2)");
            entity.Property(e => e.VatRate).HasDefaultValue(23);

            entity.HasOne(d => d.Service).WithMany()
                .HasForeignKey(d => d.ServiceId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(d => d.WorkOrder).WithMany(p => p.EstimateItems)
                .HasForeignKey(d => d.WorkOrderId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__EstimateI__WorkO__5629CD9C");
        });

        modelBuilder.Entity<NotificationLog>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__Notifica__3214EC0797113264");

            entity.Property(e => e.Channel)
                .HasMaxLength(15)
                .IsUnicode(false);
            entity.Property(e => e.Recipient)
                .HasMaxLength(100)
                .IsUnicode(false);
            entity.Property(e => e.Subject).HasMaxLength(150);

            entity.HasOne(d => d.WorkOrder).WithMany(p => p.NotificationLogs)
                .HasForeignKey(d => d.WorkOrderId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__Notificat__WorkO__59063A47");
        });

        modelBuilder.Entity<OrderComment>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__OrderCom__3214EC07611B2DB9");

            entity.Property(e => e.Content).HasMaxLength(1000);

            entity.HasOne(d => d.Author).WithMany(p => p.OrderComments)
                .HasForeignKey(d => d.AuthorId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__OrderComm__Autho__5812160E");

            entity.HasOne(d => d.WorkOrder).WithMany(p => p.OrderComments)
                .HasForeignKey(d => d.WorkOrderId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__OrderComm__WorkO__571DF1D5");
        });

        modelBuilder.Entity<ServiceCategory>(entity =>
        {
            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.Slug).IsUnique();

            entity.Property(e => e.Slug)
                .HasMaxLength(50)
                .IsUnicode(false);
            entity.Property(e => e.Name).HasMaxLength(100);
            entity.Property(e => e.Description).HasMaxLength(300);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
        });

        modelBuilder.Entity<Service>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__Services__3214EC07DF31A14E");

            entity.Property(e => e.DefaultVatRate).HasDefaultValue(23);
            entity.Property(e => e.Description).HasMaxLength(500);
            entity.Property(e => e.EstimatedPrice).HasColumnType("decimal(10, 2)");
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.Name).HasMaxLength(150);

            entity.HasOne(d => d.ServiceCategory).WithMany(p => p.Services)
                .HasForeignKey(d => d.ServiceCategoryId)
                .OnDelete(DeleteBehavior.ClientSetNull);
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__Users__3214EC07628D1F28");

            entity.HasIndex(e => e.Email, "UQ__Users__A9D10534C3DEC820").IsUnique();

            entity.Property(e => e.Email)
                .HasMaxLength(100)
                .IsUnicode(false);
            entity.Property(e => e.FirstName).HasMaxLength(60);
            entity.Property(e => e.LastName).HasMaxLength(60);
            entity.Property(e => e.PasswordHash)
                .HasMaxLength(255)
                .IsUnicode(false);
            entity.Property(e => e.Phone)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.Role)
                .HasMaxLength(20)
                .IsUnicode(false);
        });

        modelBuilder.Entity<Vehicle>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__Vehicles__3214EC0755432B9F");

            entity.Property(e => e.Brand).HasMaxLength(50);
            entity.Property(e => e.EngineCode)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.FuelType)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.LicensePlate)
                .HasMaxLength(15)
                .IsUnicode(false);
            entity.Property(e => e.Model).HasMaxLength(50);
            entity.Property(e => e.TransmissionType)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.Vin)
                .HasMaxLength(17)
                .IsUnicode(false);

            entity.HasOne(d => d.Owner).WithMany(p => p.Vehicles)
                .HasForeignKey(d => d.OwnerId)
                .HasConstraintName("FK__Vehicles__OwnerI__4D94879B");
        });

        modelBuilder.Entity<WorkOrder>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PK__WorkOrde__3214EC0758E0B68F");

            entity.HasIndex(e => e.OrderNumber, "UQ__WorkOrde__CAC5E74373BBC72C").IsUnique();

            entity.HasIndex(e => e.PublicTrackingToken, "UQ__WorkOrde__E7D52F66AC0C6003").IsUnique();

            entity.Property(e => e.ClientFaultDescription).HasMaxLength(1000);
            entity.Property(e => e.EstimateStatus)
                .HasMaxLength(25)
                .IsUnicode(false);
            entity.Property(e => e.GuestPhone)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.MechanicDiagnosis).HasMaxLength(1500);
            entity.Property(e => e.OrderNumber)
                .HasMaxLength(25)
                .IsUnicode(false);
            entity.Property(e => e.PartsToReplaceNote).HasMaxLength(1500);
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .IsUnicode(false);
            entity.Property(e => e.WorkSummary).HasMaxLength(1500);

            entity.HasOne(d => d.Advisor).WithMany(p => p.WorkOrderAdvisors)
                .HasForeignKey(d => d.AdvisorId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__WorkOrder__Advis__5441852A");

            entity.HasOne(d => d.Booking).WithMany(p => p.WorkOrders)
                .HasForeignKey(d => d.BookingId)
                .HasConstraintName("FK__WorkOrder__Booki__5165187F");

            entity.HasOne(d => d.Client).WithMany(p => p.WorkOrderClients)
                .HasForeignKey(d => d.ClientId)
                .HasConstraintName("FK__WorkOrder__Clien__534D60F1");

            entity.HasOne(d => d.Mechanic).WithMany(p => p.WorkOrderMechanics)
                .HasForeignKey(d => d.MechanicId)
                .HasConstraintName("FK__WorkOrder__Mecha__5535A963");

            entity.HasOne(d => d.ServiceCategory).WithMany(p => p.WorkOrders)
                .HasForeignKey(d => d.ServiceCategoryId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(d => d.Vehicle).WithMany(p => p.WorkOrders)
                .HasForeignKey(d => d.VehicleId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK__WorkOrder__Vehic__52593CB8");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}

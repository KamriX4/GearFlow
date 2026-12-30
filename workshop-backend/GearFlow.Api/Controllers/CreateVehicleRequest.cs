using GearFlow.Api.Models;

namespace GearFlow.Api.Controllers;

public record CreateVehicleRequest(
    string? Brand,
    string? Model,
    int? Year,
    string? FuelType,
    string? TransmissionType,
    string? LicensePlate,
    string? Vin)
{
    public string? ValidationError()
    {
        if (string.IsNullOrWhiteSpace(Brand) || string.IsNullOrWhiteSpace(Model))
            return "Podaj markę i model pojazdu.";
        if (Brand.Trim().Length > 50 || Model.Trim().Length > 50)
            return "Marka i model mogą mieć po 50 znaków.";
        if (Year < 1950 || Year > DateTime.UtcNow.Year + 1)
            return $"Podaj rok produkcji od 1950 do {DateTime.UtcNow.Year + 1}.";
        if (FuelType?.Trim().Length > 20 || TransmissionType?.Trim().Length > 20)
            return "Paliwo i skrzynia biegów mogą mieć po 20 znaków.";
        if (LicensePlate?.Trim().Length > 15)
            return "Numer rejestracyjny może mieć do 15 znaków.";
        if (!string.IsNullOrWhiteSpace(Vin) && Vin.Trim().Length != 17)
            return "Numer VIN musi mieć 17 znaków.";
        return null;
    }

    public Vehicle ToVehicle(int? ownerId) => new()
    {
        OwnerId = ownerId,
        Brand = Brand!.Trim(),
        Model = Model!.Trim(),
        Year = Year,
        FuelType = string.IsNullOrWhiteSpace(FuelType) ? null : FuelType.Trim(),
        TransmissionType = string.IsNullOrWhiteSpace(TransmissionType) ? null : TransmissionType.Trim(),
        LicensePlate = string.IsNullOrWhiteSpace(LicensePlate) ? "BRAK" : LicensePlate.Trim().ToUpperInvariant(),
        Vin = string.IsNullOrWhiteSpace(Vin) ? null : Vin.Trim().ToUpperInvariant()
    };
}

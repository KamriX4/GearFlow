using GearFlow.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Data;

public static class DbInitializer
{
    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<GearFlowDbContext>();

        await SeedServiceCategoriesAsync(db);
    }

    private static async Task SeedServiceCategoriesAsync(GearFlowDbContext db)
    {
        if (await db.ServiceCategories.AnyAsync()) return;

        db.ServiceCategories.AddRange(
            new ServiceCategory { Slug = "serwis-olejowy", Name = "Serwis olejowy", Description = "Wymiana oleju silnikowego, filtrów oraz płynów eksploatacyjnych" },
            new ServiceCategory { Slug = "silnik-i-osprzet", Name = "Silnik i osprzęt", Description = "Diagnostyka i naprawa jednostki napędowej, dolotu, turbo i wtrysku" },
            new ServiceCategory { Slug = "klimatyzacja", Name = "Klimatyzacja", Description = "Serwis układu klimatyzacji, szczelność, odgrzybianie i sprężarki" },
            new ServiceCategory { Slug = "rozrzad-i-naped", Name = "Rozrząd i napęd", Description = "Wymiana rozrządu, sprzęgła, koła dwumasowego oraz obsługa skrzyni biegów" },
            new ServiceCategory { Slug = "diagnostyka", Name = "Diagnostyka", Description = "Kompleksowa diagnostyka komputerowa i przegląd przed zakupem" },
            new ServiceCategory { Slug = "elektronika", Name = "Elektronika", Description = "Naprawa instalacji elektrycznej, czujników, akumulatora i sterowników" },
            new ServiceCategory { Slug = "uklad-hamulcowy", Name = "Układ hamulcowy", Description = "Wymiana tarcz, klocków, regeneracja zacisków i wymiana płynu hamulcowego" },
            new ServiceCategory { Slug = "zawieszenie-i-uklad-kierowniczy", Name = "Zawieszenie i układ kierowniczy", Description = "Naprawa zawieszenia, układu kierowniczego oraz ustawienie geometrii kół" },
            new ServiceCategory { Slug = "inne", Name = "Inne / Nietypowa usterka", Description = "Zgłoszenia wykraczające poza standardowe kategorie lub wymagające weryfikacji" }
        );

        await db.SaveChangesAsync();
    }
}
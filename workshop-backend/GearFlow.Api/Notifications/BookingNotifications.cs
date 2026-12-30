using GearFlow.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace GearFlow.Api.Notifications;

// Docelowo kolejka przejmie wysyłkę poza żądaniem HTTP.
// Bez zarejestrowanej implementacji nie tworzymy ani nie zapisujemy wiadomości.
public interface IBookingNotificationQueue
{
    Task EnqueueAsync(int bookingId, BookingMessage sms, BookingMessage? email);
}

public sealed record BookingMessage(string Recipient, string Body, string? Subject = null)
{
    public override string ToString() => nameof(BookingMessage);
}

public sealed class BookingNotifications(
    GearFlowDbContext db,
    IConfiguration config,
    ILogger<BookingNotifications> logger,
    IBookingNotificationQueue? queue = null)
{
    public async Task OnSubmittedAsync(Booking booking)
    {
        if (queue is null) return;

        try
        {
            // Adres publiczny z konfiguracji, nigdy z nagłówków żądania.
            if (!Uri.TryCreate(config["BookingNotifications:PublicSiteUrl"], UriKind.Absolute, out var site)
                || site.Scheme != Uri.UriSchemeHttps || site.UserInfo.Length != 0
                || site.AbsolutePath != "/" || site.Query.Length != 0 || site.Fragment.Length != 0)
            {
                logger.LogWarning("Brak poprawnego adresu strony do powiadomień o rezerwacji.");
                return;
            }

            var link = new Uri(site, $"/status#{booking.PublicTrackingToken:D}").AbsoluteUri;
            var address = booking.ClientId is int ownerId
                ? await db.Users.Where(u => u.Id == ownerId).Select(u => u.Email).SingleOrDefaultAsync()
                : booking.GuestEmail;

            var sms = new BookingMessage(booking.ContactPhone,
                $"GearFlow: Zgłoszenie czeka na decyzję warsztatu. Sprawdź status: {link}");
            var email = string.IsNullOrWhiteSpace(address) ? null : new BookingMessage(
                address,
                $"""
                Dziękujemy za zgłoszenie wizyty na {booking.PreferredDate:dd.MM.yyyy}, godz. {booking.PreferredDate:HH:mm}.
                Termin nie jest jeszcze potwierdzony. Przed przyjazdem poczekaj na potwierdzenie warsztatu.

                Sprawdź status rezerwacji
                {link}

                Zachowaj ten prywatny link i nie udostępniaj go innym osobom.
                """,
                "GearFlow – zgłoszenie wizyty czeka na decyzję warsztatu");

            await queue.EnqueueAsync(booking.Id, sms, email);
        }
        catch (Exception)
        {
            // Rezerwacja jest już zapisana. Nie ujawniamy danych odbiorcy ani linku w logach.
            logger.LogError("Nie udało się przygotować powiadomień dla rezerwacji {BookingId}.", booking.Id);
        }
    }
}

using System.Net;
using System.Net.Mail;

namespace GearFlow.Api.Registration;

public interface IRegistrationMailer
{
    Task<bool> SendAsync(string address, string code, CancellationToken cancellation, string purpose);
}

public sealed class SmtpRegistrationMailer(IConfiguration configuration, ILogger<SmtpRegistrationMailer> log)
    : IRegistrationMailer
{
    public async Task<bool> SendAsync(string address, string code, CancellationToken cancellation, string purpose)
    {
        var smtp = configuration.GetSection("Smtp");
        if (string.IsNullOrWhiteSpace(smtp["Host"]) || !MailAddress.TryCreate(smtp["From"], out var from)
            || !int.TryParse(smtp["Port"] ?? "587", out var port) || port is < 1 or > 65535)
        {
            log.LogError("Brak prawidłowej konfiguracji SMTP dla kodów potwierdzających.");
            return false;
        }

        using var client = new SmtpClient(smtp["Host"], port) { EnableSsl = true };
        if (!string.IsNullOrWhiteSpace(smtp["Username"]))
            client.Credentials = new NetworkCredential(smtp["Username"], smtp["Password"]);
        using var message = new MailMessage(from, new MailAddress(address))
        {
            Subject = $"GearFlow – potwierdź {purpose}",
            Body = $"Aby potwierdzić {purpose} w GearFlow, wpisz kod {code}. Jest ważny przez 10 minut.\n\n"
                + "Jeśli nie rozpoznajesz tej prośby, zignoruj wiadomość. Nie przekazuj nikomu kodu."
        };
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(8));
        try
        {
            await client.SendMailAsync(message, timeout.Token);
            return true;
        }
        catch (Exception ex) when (ex is SmtpException or OperationCanceledException or InvalidOperationException)
        {
            log.LogWarning("Wysyłka kodu nie powiodła się ({Type}).", ex.GetType().Name);
            return false;
        }
    }
}

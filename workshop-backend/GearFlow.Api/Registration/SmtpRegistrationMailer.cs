using System.Net;
using System.Net.Mail;

namespace GearFlow.Api.Registration;

public interface IRegistrationMailer
{
    Task<bool> SendAsync(string address, string code, CancellationToken cancellation);
}

public sealed class SmtpRegistrationMailer(IConfiguration configuration, ILogger<SmtpRegistrationMailer> log)
    : IRegistrationMailer
{
    public async Task<bool> SendAsync(string address, string code, CancellationToken cancellation)
    {
        var smtp = configuration.GetSection("Smtp");
        if (string.IsNullOrWhiteSpace(smtp["Host"]) || !MailAddress.TryCreate(smtp["From"], out var from)
            || !int.TryParse(smtp["Port"] ?? "587", out var port) || port is < 1 or > 65535)
        {
            log.LogError("Brak prawidłowej konfiguracji SMTP dla rejestracji.");
            return false;
        }

        using var client = new SmtpClient(smtp["Host"], port) { EnableSsl = true };
        if (!string.IsNullOrWhiteSpace(smtp["Username"]))
            client.Credentials = new NetworkCredential(smtp["Username"], smtp["Password"]);
        using var message = new MailMessage(from, new MailAddress(address))
        {
            Subject = "GearFlow – potwierdź adres e-mail",
            Body = $"Twój kod rejestracji w GearFlow to {code}. Jest ważny przez 10 minut.\n\n"
                + "Jeśli nie zakładasz konta, zignoruj tę wiadomość. Nie przekazuj nikomu tego kodu."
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
            log.LogWarning("Wysyłka kodu rejestracji nie powiodła się ({Type}).", ex.GetType().Name);
            return false;
        }
    }
}

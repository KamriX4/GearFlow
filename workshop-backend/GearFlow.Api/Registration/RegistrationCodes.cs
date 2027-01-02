using System.Security.Cryptography;
using GearFlow.Api.Models;
using Microsoft.Extensions.Caching.Memory;

namespace GearFlow.Api.Registration;

public record AccountChange(int UserId, Guid? Version, string? Email, string? PasswordHash, bool VerifyNewEmail = false);

public sealed class RegistrationCodes(IMemoryCache cache, TimeProvider clock, IRegistrationMailer mailer)
{
    private readonly object gate = new();
    private sealed record Pending<T>(Guid Id, T Value, string Code, DateTimeOffset Sent)
    {
        public int AttemptsLeft { get; set; } = 5;
    }

    public Task<(Guid? Id, bool Throttled)> SendAsync(User account, CancellationToken cancellation) =>
        Send("registration:" + account.Email, account.Email, account, "rejestrację", cancellation);

    public Task<(Guid? Id, bool Throttled)> SendChangeAsync(AccountChange change, string address, CancellationToken cancellation) =>
        Send("account:" + change.UserId, address, change, change.VerifyNewEmail ? "nowy adres e-mail" :
            change.Email != null ? "zmianę adresu e-mail" : "zmianę hasła", cancellation);

    private async Task<(Guid? Id, bool Throttled)> Send<T>(string key, string address, T value, string purpose,
        CancellationToken cancellation)
    {
        Pending<T> pending;
        lock (gate)
        {
            var now = clock.GetUtcNow();
            if (cache.Get<Pending<T>>(key) is { } previous && now - previous.Sent < TimeSpan.FromMinutes(1))
                return (null, true);

            pending = new Pending<T>(Guid.NewGuid(), value,
                RandomNumberGenerator.GetInt32(1_000_000).ToString("D6"), now);
            cache.Set(key, pending, TimeSpan.FromMinutes(10));
        }

        var delivered = false;
        try
        {
            delivered = await mailer.SendAsync(address, pending.Code, cancellation, purpose);
            return (delivered ? pending.Id : null, false);
        }
        finally
        {
            if (!delivered)
            {
                lock (gate)
                    if (cache.Get<Pending<T>>(key)?.Id == pending.Id) cache.Remove(key);
            }
        }
    }

    public User? Consume(string email, Guid id, string code) => Consume<User>("registration:" + email, id, code);

    public AccountChange? ConsumeChange(int userId, Guid id, string code) =>
        Consume<AccountChange>("account:" + userId, id, code);

    private T? Consume<T>(string key, Guid id, string code) where T : class
    {
        lock (gate)
        {
            var pending = cache.Get<Pending<T>>(key);
            if (pending == null || pending.Id != id || pending.AttemptsLeft == 0
                || clock.GetUtcNow() - pending.Sent >= TimeSpan.FromMinutes(10))
                return null;

            pending.AttemptsLeft--;
            if (pending.Code != code) return null;
            cache.Remove(key);
            return pending.Value;
        }
    }
}

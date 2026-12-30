using System.Security.Cryptography;
using GearFlow.Api.Models;
using Microsoft.Extensions.Caching.Memory;

namespace GearFlow.Api.Registration;

// Rejestracje oczekujące nie zajmują adresu w tabeli Users.
public sealed class RegistrationCodes(IMemoryCache cache, TimeProvider clock, IRegistrationMailer mailer)
{
    private readonly object gate = new();
    private sealed record Pending(Guid Id, User Account, string Code, DateTimeOffset Sent)
    {
        public int AttemptsLeft { get; set; } = 5;
    }

    public async Task<(Guid? Id, bool Throttled)> SendAsync(User account, CancellationToken cancellation)
    {
        var key = "registration:" + account.Email;
        Pending pending;
        lock (gate)
        {
            var now = clock.GetUtcNow();
            if (cache.Get<Pending>(key) is { } previous && now - previous.Sent < TimeSpan.FromMinutes(1))
                return (null, true);

            pending = new Pending(Guid.NewGuid(), account,
                RandomNumberGenerator.GetInt32(1_000_000).ToString("D6"), now);
            cache.Set(key, pending, TimeSpan.FromMinutes(10));
        }

        var delivered = false;
        try
        {
            delivered = await mailer.SendAsync(account.Email, pending.Code, cancellation);
            return (delivered ? pending.Id : null, false);
        }
        finally
        {
            if (!delivered)
            {
                lock (gate)
                    if (cache.Get<Pending>(key)?.Id == pending.Id) cache.Remove(key);
            }
        }
    }

    public User? Consume(string email, Guid id, string code)
    {
        var key = "registration:" + email;
        lock (gate)
        {
            var pending = cache.Get<Pending>(key);
            if (pending == null || pending.Id != id || pending.AttemptsLeft == 0
                || clock.GetUtcNow() - pending.Sent >= TimeSpan.FromMinutes(10))
                return null;

            pending.AttemptsLeft--;
            if (pending.Code != code) return null;
            cache.Remove(key);
            return pending.Account;
        }
    }
}

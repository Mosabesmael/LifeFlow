using System.Net;
using System.Net.Mail;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Hosting;

namespace LifeFlow.Infrastructure.Identity;

public sealed class AccountEmail(EmailOptions options, IHostEnvironment environment)
{
    public async Task Send(string email, string route, string subject, string code, CancellationToken ct)
    {
        var link = QueryHelpers.AddQueryString($"{options.WebBaseUrl.TrimEnd('/')}/{route}", new Dictionary<string, string?>
        {
            ["email"] = email,
            ["code"] = code
        });
        var body = $"{subject}\n\n{link}\n\nIf you did not request this email, you can ignore it.";
        if (string.IsNullOrWhiteSpace(options.Host) && (environment.IsDevelopment() || environment.IsEnvironment("Testing")))
        {
            // Local mail is deliberately separate from application logs and is excluded from source control.
            var directory = options.DevelopmentMailbox ?? Path.Combine(environment.ContentRootPath, ".lifeflow-mail");
            Directory.CreateDirectory(directory);
            await File.WriteAllTextAsync(Path.Combine(directory, $"{Guid.NewGuid():N}.txt"), $"To: {email}\n{body}", ct);
            return;
        }

        using var client = new SmtpClient(options.Host, options.Port) { EnableSsl = true };
        if (!string.IsNullOrEmpty(options.Username))
            client.Credentials = new NetworkCredential(options.Username, options.Password);
        using var message = new MailMessage(options.From, email, subject, body);
        await client.SendMailAsync(message, ct);
    }
}

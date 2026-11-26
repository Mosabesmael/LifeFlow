using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using Microsoft.AspNetCore.WebUtilities;
using WebPush;

namespace LifeFlow.Infrastructure.Planning;

public sealed class PushOptions
{
    public string? ExpoProjectId { get; init; }
    public string? ExpoAccessToken { get; init; }
    public string? WebSubject { get; init; }
    public string? WebPublicKey { get; init; }
    public string? WebPrivateKey { get; init; }
    public bool ExpoEnabled => Guid.TryParse(ExpoProjectId, out _);
    public bool WebEnabled => !string.IsNullOrWhiteSpace(WebSubject) &&
        !string.IsNullOrWhiteSpace(WebPublicKey) && !string.IsNullOrWhiteSpace(WebPrivateKey);
}

public sealed record PushResult(bool Accepted, string Reason, bool Retry = false, bool Invalid = false, string? Receipt = null);

public sealed partial class PushTransport(IHttpClientFactory clients, PushOptions options)
{
    public async Task<PushResult> Send(PushDevice device, Guid notification, bool arabic, CancellationToken ct)
    {
        var message = arabic ? "عندك تذكير جديد في LifeFlow." : "You have a new reminder in LifeFlow.";
        try
        {
            Validate(new(device.Channel, device.Endpoint, device.PublicKey, device.Auth));
            using var http = clients.CreateClient("LifeFlowPush");
            return device.Channel switch
            {
                PushChannel.Expo when options.ExpoEnabled => await SendExpo(http, device.Endpoint, notification, message, ct),
                PushChannel.Web when options.WebEnabled => await SendWeb(http, device, notification, message, ct),
                _ => new(false, "channelUnavailable")
            };
        }
        catch (WebPushException ex)
        {
            return HTTPStatus(ex.StatusCode);
        }
        catch (RuleViolation) { return new(false, "subscriptionInvalid", Invalid: true); }
        catch (ArgumentException) { return new(false, "pushConfiguration"); }
        catch (HttpRequestException) { return new(false, "transportUncertain"); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new(false, "transportTimeout"); }
        catch (JsonException) { return new(false, "providerResponse"); }
    }

    public async Task<string?> CheckExpoReceipt(string id, CancellationToken ct)
    {
        using var http = clients.CreateClient("LifeFlowPush");
        using var request = ExpoRequest("getReceipts", new { ids = new[] { id } });
        using var response = await http.SendAsync(request, ct);
        if (!response.IsSuccessStatusCode) return null;
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        return body.RootElement.TryGetProperty("data", out var data) && data.TryGetProperty(id, out var receipt)
            ? Status(receipt) : null;
    }

    private async Task<PushResult> SendExpo(HttpClient http, string token, Guid notification, string message, CancellationToken ct)
    {
        using var request = ExpoRequest("send", new { to = token, title = "LifeFlow", body = message, ttl = 3600,
            channelId = "reminders", data = new { url = "/notifications", notification } });
        using var response = await http.SendAsync(request, ct);
        if (!response.IsSuccessStatusCode) return HTTPStatus(response.StatusCode);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        if (!body.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object)
            return new(false, "providerResponse");
        var status = Status(data);
        return status switch
        {
            "ok" => new(true, "accepted", Receipt: data.TryGetProperty("id", out var id) ? id.GetString() : null),
            "DeviceNotRegistered" => new(false, "unregistered", Invalid: true),
            "MessageRateExceeded" => new(false, "providerRate", Retry: true),
            _ => new(false, "providerRejected")
        };
    }

    private HttpRequestMessage ExpoRequest(string action, object content)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, $"https://exp.host/--/api/v2/push/{action}")
        {
            Content = JsonContent.Create(content)
        };
        if (!string.IsNullOrWhiteSpace(options.ExpoAccessToken))
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.ExpoAccessToken);
        return request;
    }

    private async Task<PushResult> SendWeb(HttpClient http, PushDevice device, Guid notification, string body, CancellationToken ct)
    {
        using var client = new WebPushClient(http);
        var keys = new VapidDetails(options.WebSubject, options.WebPublicKey, options.WebPrivateKey);
        var subscription = new PushSubscription(device.Endpoint, device.PublicKey, device.Auth);
        var payload = JsonSerializer.Serialize(new { title = "LifeFlow", body, url = "/notifications", notification });
        using var request = client.GenerateRequestDetails(subscription, payload,
            new Dictionary<string, object> { ["vapidDetails"] = keys, ["TTL"] = 3600 });
        using var response = await http.SendAsync(request, ct);
        return response.IsSuccessStatusCode ? new(true, "accepted") : HTTPStatus(response.StatusCode);
    }

    private static string Status(JsonElement entry)
    {
        if (entry.TryGetProperty("status", out var status) && status.GetString() == "ok") return "ok";
        return entry.TryGetProperty("details", out var details) && details.TryGetProperty("error", out var error)
            ? error.GetString() ?? "error" : "error";
    }

    private static PushResult HTTPStatus(HttpStatusCode code) => code switch
    {
        HttpStatusCode.Gone or HttpStatusCode.NotFound => new(false, "unregistered", Invalid: true),
        HttpStatusCode.TooManyRequests => new(false, "providerRate", Retry: true),
        >= (HttpStatusCode)500 => new(false, "providerUnavailable", Retry: true),
        _ => new(false, "providerRejected")
    };

    public static void Validate(PushWrite input)
    {
        if (input.Channel == PushChannel.Expo)
        {
            if (input.Endpoint is not { Length: > 0 and <= 150 } || !ExpoToken().IsMatch(input.Endpoint))
                throw new RuleViolation("Enter a valid Expo push token.");
            return;
        }
        if (input.Channel != PushChannel.Web || input.Endpoint is not { Length: > 0 and <= 2048 } ||
            !Uri.TryCreate(input.Endpoint, UriKind.Absolute, out var uri) || uri.Scheme != "https" || !uri.IsDefaultPort ||
            uri.UserInfo.Length != 0 || uri.Fragment.Length != 0 || !AllowedHost(uri) ||
            !ValidKey(input.PublicKey, 65, true) || !ValidKey(input.Auth, 16, false))
            throw new RuleViolation("Use a subscription from a supported web push service.");
    }

    private static bool ValidKey(string? value, int length, bool point)
    {
        if (value is not { Length: > 0 and <= 128 }) return false;
        try
        {
            var decoded = WebEncoders.Base64UrlDecode(value);
            return decoded.Length == length && (!point || decoded[0] == 4);
        }
        catch (FormatException) { return false; }
    }

    private static bool AllowedHost(Uri uri) => uri.IdnHost switch
    {
        "fcm.googleapis.com" => uri.AbsolutePath.StartsWith("/fcm/send/", StringComparison.Ordinal),
        "updates.push.services.mozilla.com" or "push.services.mozilla.com" or "web.push.apple.com" => true,
        var host => host.EndsWith(".notify.windows.com", StringComparison.Ordinal)
    };

    [GeneratedRegex(@"^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]+\]$", RegexOptions.CultureInvariant)]
    private static partial Regex ExpoToken();
}

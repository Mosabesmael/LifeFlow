using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using LifeFlow.Application;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace LifeFlow.Infrastructure.Library;

public static class LibraryRegistration
{
    public const long MaximumFileBytes = 20 * 1024 * 1024;

    public static IServiceCollection AddLibrary(this IServiceCollection services, IConfiguration config, IHostEnvironment environment)
    {
        var max = config.GetValue("Library:MaxUploadBytes", 10 * 1024 * 1024L);
        var quota = config.GetValue("Library:QuotaBytes", 100 * 1024 * 1024L);
        if (max < 1 || max > MaximumFileBytes || quota < max)
            throw new InvalidOperationException("Configure a library upload size within 20 MiB and a quota that covers it.");
        services.AddSingleton(new LibraryStorageLimits(max, quota));
        services.TryAddSingleton<ILibraryFileScanner, LibraryPassThroughScanner>();
        var provider = config["Library:Provider"] ?? (environment.IsProduction() ? "S3" : "Local");
        if (provider.Equals("S3", StringComparison.OrdinalIgnoreCase))
        {
            var settings = LibraryS3Settings.Load(config, environment.IsProduction());
            services.AddSingleton(settings);
            services.AddHttpClient<LibraryS3Storage>(client => client.Timeout = TimeSpan.FromSeconds(30))
                .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
            services.AddScoped<ILibraryObjectStorage>(provider => provider.GetRequiredService<LibraryS3Storage>());
        }
        else if (provider.Equals("Local", StringComparison.OrdinalIgnoreCase) && !environment.IsProduction())
        {
            var folder = config["Library:LocalPath"] ?? (environment.IsEnvironment("Testing")
                ? Path.Combine(Path.GetTempPath(), "LifeFlowLibraryTests")
                : Path.Combine(environment.ContentRootPath, ".lifeflow-library"));
            services.AddSingleton<ILibraryObjectStorage>(new LibraryLocalStorage(folder));
        }
        else throw new InvalidOperationException("Configure a private S3-compatible library bucket in production.");

        services.AddDataProtection();
        services.AddScoped<LibraryService>();
        services.AddScoped<AccountFileCleanup>();
        services.AddScoped<IAccountData, LifeFlow.Infrastructure.Persistence.AccountData>();
        services.AddScoped<ILibraryService>(provider => provider.GetRequiredService<LibraryService>());
        services.AddHostedService<LibraryStorageCleanup>();
        return services;
    }
}

internal sealed record LibraryStorageLimits(long MaxUploadBytes, long QuotaBytes);

internal sealed class LibraryPassThroughScanner : ILibraryFileScanner
{
    public ValueTask Scan(ReadOnlyMemory<byte> file, string contentType, CancellationToken ct) => ValueTask.CompletedTask;
}

internal sealed class LibraryLocalStorage(string root) : ILibraryObjectStorage
{
    private readonly string root = Path.GetFullPath(root);

    public async Task Write(Guid userId, Guid objectId, byte[] content, CancellationToken ct)
    {
        var location = Location(userId, objectId);
        Directory.CreateDirectory(Path.GetDirectoryName(location)!);
        await File.WriteAllBytesAsync(location + ".pending", content, ct);
        File.Move(location + ".pending", location);
    }

    public Task<Stream> Read(Guid userId, Guid objectId, CancellationToken ct)
    {
        try
        {
            Stream stream = new FileStream(Location(userId, objectId), FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete,
                bufferSize: 64 * 1024, FileOptions.Asynchronous | FileOptions.SequentialScan);
            return Task.FromResult(stream);
        }
        catch (FileNotFoundException) { throw new MissingRecord("File"); }
        catch (DirectoryNotFoundException) { throw new MissingRecord("File"); }
    }

    public Task Delete(Guid userId, Guid objectId, CancellationToken ct)
    {
        var location = Location(userId, objectId);
        try
        {
            File.Delete(location);
            File.Delete(location + ".pending");
        }
        catch (DirectoryNotFoundException) { }
        return Task.CompletedTask;
    }

    private string Location(Guid userId, Guid objectId) => Path.Combine(root, userId.ToString("N"), objectId.ToString("N"));
}

internal sealed class LibraryS3Settings(Uri endpoint, string bucket, string region, string key, string secret, string? sessionToken)
{
    public Uri Endpoint { get; } = endpoint;
    public string Bucket { get; } = bucket;
    public string Region { get; } = region;
    public string Key { get; } = key;
    public string Secret { get; } = secret;
    public string? SessionToken { get; } = sessionToken;

    public static LibraryS3Settings Load(IConfiguration configuration, bool production)
    {
        var config = configuration.GetSection("Library:S3");
        var region = config["Region"] ?? "us-east-1";
        var bucket = config["Bucket"];
        var key = config["AccessKeyId"];
        var secret = config["SecretAccessKey"];
        var token = config["SessionToken"];
        if (!Uri.TryCreate(config["Endpoint"], UriKind.Absolute, out var endpoint) || endpoint.Scheme is not ("http" or "https") ||
            production && endpoint.Scheme != "https" || endpoint.UserInfo.Length != 0 || endpoint.AbsolutePath != "/" ||
            endpoint.Query.Length != 0 || endpoint.Fragment.Length != 0 ||
            bucket is null or { Length: < 3 or > 63 } || bucket.Any(c => !char.IsAsciiLetterLower(c) && !char.IsAsciiDigit(c) && c is not ('-' or '.')) ||
            string.IsNullOrWhiteSpace(key) || string.IsNullOrWhiteSpace(secret) ||
            string.IsNullOrWhiteSpace(region) || region.Any(c => !char.IsAsciiLetterLower(c) && !char.IsAsciiDigit(c) && c != '-'))
            throw new InvalidOperationException("Configure the library S3 origin, private bucket, signing region, and credentials.");
        return new LibraryS3Settings(endpoint, bucket, region, key, secret, token);
    }
}

internal sealed class LibraryS3Storage(HttpClient client, LibraryS3Settings settings, TimeProvider clock)
    : ILibraryObjectStorage
{
    public async Task Write(Guid userId, Guid objectId, byte[] content, CancellationToken ct)
    {
        using var request = SignedRequest(HttpMethod.Put, userId, objectId, content);
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        response.EnsureSuccessStatusCode();
    }

    public async Task<Stream> Read(Guid userId, Guid objectId, CancellationToken ct)
    {
        using var request = SignedRequest(HttpMethod.Get, userId, objectId, []);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(30));
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token);
        if (response.StatusCode == HttpStatusCode.NotFound) throw new MissingRecord("File");
        response.EnsureSuccessStatusCode();
        if (response.Content.Headers.ContentLength is not long length || length <= 0 || length > LibraryRegistration.MaximumFileBytes)
            throw new IOException("The object store returned an invalid file length.");
        await using var source = await response.Content.ReadAsStreamAsync(deadline.Token);
        var bytes = new byte[(int)length];
        if (await source.ReadAtLeastAsync(bytes, bytes.Length, false, deadline.Token) != bytes.Length ||
            await source.ReadAsync(new byte[1], deadline.Token) != 0)
            throw new IOException("The stored object differs from its expected length.");
        return new MemoryStream(bytes, writable: false);
    }

    public async Task Delete(Guid userId, Guid objectId, CancellationToken ct)
    {
        using var request = SignedRequest(HttpMethod.Delete, userId, objectId, []);
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        if (response.StatusCode != HttpStatusCode.NotFound) response.EnsureSuccessStatusCode();
    }

    private HttpRequestMessage SignedRequest(HttpMethod method, Guid userId, Guid objectId, byte[] content)
    {
        var path = $"/{settings.Bucket}/lifeflow/{userId:N}/{objectId:N}";
        var uri = new Uri(settings.Endpoint, path);
        var instant = clock.GetUtcNow();
        var timestamp = instant.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);
        var date = instant.ToString("yyyyMMdd", CultureInfo.InvariantCulture);
        var hash = Convert.ToHexStringLower(SHA256.HashData(content));
        var scope = $"{date}/{settings.Region}/s3/aws4_request";
        var headers = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["host"] = uri.Authority,
            ["x-amz-content-sha256"] = hash,
            ["x-amz-date"] = timestamp
        };
        if (!string.IsNullOrEmpty(settings.SessionToken)) headers["x-amz-security-token"] = settings.SessionToken;
        var names = string.Join(';', headers.Keys);
        var canonical = string.Concat(headers.Select(pair => $"{pair.Key}:{pair.Value}\n"));
        var canonicalRequest = $"{method.Method}\n{path}\n\n{canonical}\n{names}\n{hash}";
        var requestHash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonicalRequest)));
        var data = $"AWS4-HMAC-SHA256\n{timestamp}\n{scope}\n{requestHash}";
        var dateKey = Sign(Encoding.UTF8.GetBytes("AWS4" + settings.Secret), date);
        var regionKey = Sign(dateKey, settings.Region);
        var signingKey = Sign(Sign(regionKey, "s3"), "aws4_request");
        var signature = Convert.ToHexStringLower(Sign(signingKey, data));
        var request = new HttpRequestMessage(method, uri);
        foreach (var pair in headers) request.Headers.TryAddWithoutValidation(pair.Key, pair.Value);
        request.Headers.Authorization = new AuthenticationHeaderValue("AWS4-HMAC-SHA256",
            $"Credential={settings.Key}/{scope},SignedHeaders={names},Signature={signature}");
        if (method == HttpMethod.Put) request.Content = new ByteArrayContent(content);
        return request;
    }

    private static byte[] Sign(byte[] key, string data) => HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(data));
}

internal sealed class LibraryStorageCleanup(IServiceScopeFactory scopes, ILogger<LibraryStorageCleanup> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<AccountFileCleanup>().Drain(null, stoppingToken);
                await scope.ServiceProvider.GetRequiredService<LibraryService>().CleanStorage(stoppingToken);
            }
            catch (Exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("Library object cleanup will retry on the next interval.");
            }
        }
    }
}

using System.IdentityModel.Tokens.Jwt;
using LifeFlow.Application;

namespace LifeFlow.API;

public sealed class HttpCurrentUser(IHttpContextAccessor context) : ICurrentUser
{
    public Guid Id => Get(JwtRegisteredClaimNames.Sub);
    public Guid SessionId => Get(JwtRegisteredClaimNames.Sid);

    private Guid Get(string claim) => Guid.TryParse(context.HttpContext?.User.FindFirst(claim)?.Value, out var id)
        ? id : throw new RejectedCredentials();
}

public sealed class WebOrigins(string[] origins)
{
    public bool Allows(HttpRequest request) =>
        request.Headers["X-LifeFlow-Client"] == "web" &&
        origins.Contains(request.Headers.Origin.ToString(), StringComparer.OrdinalIgnoreCase);
}

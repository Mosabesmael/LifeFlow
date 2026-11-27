using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LifeFlow.Application;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.IdentityModel.Tokens;

namespace LifeFlow.Infrastructure.Identity;

public sealed class SessionTokens(AuthOptions options, SymmetricSecurityKey key)
{
    public TokenPair Issue(UserSession session, string refresh, DateTimeOffset now)
    {
        var expires = now.AddMinutes(options.AccessMinutes);
        if (expires > session.ExpiresAt) expires = session.ExpiresAt;
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, session.UserId.ToString()),
            new Claim(JwtRegisteredClaimNames.Sid, session.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };
        var token = new JwtSecurityToken(options.Issuer, options.Audience, claims, now.UtcDateTime, expires.UtcDateTime,
            new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new(new JwtSecurityTokenHandler().WriteToken(token), refresh, expires, session.Id, session.UserId, session.ExpiresAt);
    }

    public static string NewRefresh() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(48));

    public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}

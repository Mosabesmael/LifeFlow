using System.IdentityModel.Tokens.Jwt;
using LifeFlow.Application;
using LifeFlow.Infrastructure.Identity;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;

namespace LifeFlow.Infrastructure;

public static class DependencyInjection
{
    public static void AddInfrastructure(this IServiceCollection services, IConfiguration config, AuthOptions auth,
        EmailOptions email, byte[] signingKey)
    {
        var connection = config.GetConnectionString("LifeFlow") ??
            throw new InvalidOperationException("Configure ConnectionStrings:LifeFlow.");
        services.AddDbContext<LifeFlowDbContext>(options => options.UseSqlServer(connection));
        services.AddIdentityCore<ApplicationUser>(options =>
        {
            options.User.RequireUniqueEmail = true;
            options.Password.RequiredLength = 12;
            options.Password.RequireUppercase = false;
            options.Password.RequireLowercase = false;
            options.Password.RequireDigit = false;
            options.Password.RequireNonAlphanumeric = false;
            options.Lockout.MaxFailedAccessAttempts = 8;
            options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
        }).AddRoles<IdentityRole<Guid>>().AddEntityFrameworkStores<LifeFlowDbContext>()
            .AddSignInManager().AddDefaultTokenProviders();
        services.Configure<DataProtectionTokenProviderOptions>(options => options.TokenLifespan = TimeSpan.FromHours(2));

        var key = new SymmetricSecurityKey(signingKey);
        services.AddSingleton(key);
        services.AddSingleton(auth);
        services.AddSingleton(email);
        services.AddSingleton(TimeProvider.System);
        services.AddScoped<SessionTokens>();
        services.AddScoped<AccountEmail>();
        services.AddScoped<IAccounts, Accounts>();
        services.AddScoped<IWorkspaceStore, WorkspaceStore>();
        services.AddScoped<WorkspaceService>();
        services.AddScoped<IWorkspaceSync, WorkspaceSync>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(bearer =>
        {
            bearer.MapInboundClaims = false;
            bearer.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true, IssuerSigningKey = key, ValidIssuer = auth.Issuer,
                ValidAudience = auth.Audience, ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                ClockSkew = TimeSpan.FromSeconds(15)
            };
            bearer.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    if (context.Principal is null ||
                        !Guid.TryParse(context.Principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId) ||
                        !Guid.TryParse(context.Principal.FindFirst(JwtRegisteredClaimNames.Sid)?.Value, out var sessionId) ||
                        !await context.HttpContext.RequestServices.GetRequiredService<IAccounts>()
                            .IsSessionActive(userId, sessionId, context.HttpContext.RequestAborted))
                        context.Fail("The session is inactive.");
                }
            };
        });
    }
}

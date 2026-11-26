using LifeFlow.Application;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;

namespace LifeFlow.Infrastructure;

public static class ProductivityDependencyInjection
{
    public static void AddProductivity(this IServiceCollection services) =>
        services.AddScoped<IProductivityService, ProductivityService>();
}

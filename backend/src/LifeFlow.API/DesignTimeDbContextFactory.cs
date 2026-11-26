using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace LifeFlow.API;

public sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<LifeFlowDbContext>
{
    public LifeFlowDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__LifeFlow") ??
            @"Server=(localdb)\MSSQLLocalDB;Database=LifeFlow;Integrated Security=true;TrustServerCertificate=true";
        var options = new DbContextOptionsBuilder<LifeFlowDbContext>().UseSqlServer(connection).Options;
        return new LifeFlowDbContext(options);
    }
}

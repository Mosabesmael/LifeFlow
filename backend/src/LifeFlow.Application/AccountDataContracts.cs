namespace LifeFlow.Application;

public interface IAccountData
{
    Task WriteArchive(Stream destination, CancellationToken ct);
    Task<bool> Erase(string password, CancellationToken ct);
}

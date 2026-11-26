using LifeFlow.Domain;

namespace LifeFlow.API;

internal static class ApiValues
{
    public static T Choice<T>(string input) where T : struct, Enum
    {
        foreach (var name in Enum.GetNames<T>())
            if (string.Equals(input, name, StringComparison.OrdinalIgnoreCase))
                return Enum.Parse<T>(name);
        throw new RuleViolation("Choose a supported option.");
    }
}

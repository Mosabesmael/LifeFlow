using LifeFlow.Application;
using LifeFlow.Domain;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.API;

public sealed class ApiErrors : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        IResult? result = exception switch
        {
            AccountValidation validation => Results.ValidationProblem(validation.Errors.ToDictionary(),
                title: validation.Message, extensions: new Dictionary<string, object?> { ["code"] = "invalidAccount" }),
            RuleViolation => Error(400, "invalidInput", exception.Message),
            BadHttpRequestException badRequest => Error(badRequest.StatusCode, "invalidInput", "The request could not be read."),
            MissingRecord => Error(404, "notFound", exception.Message),
            VersionConflict or DbUpdateConcurrencyException or SqlException { Number: 1205 } or
                DbUpdateException { InnerException: SqlException { Number: 1205 } } =>
                Error(409, "conflict", "The record changed. Reload it and try again."),
            RejectedCredentials => Error(401, "invalidCredentials", exception.Message),
            EmailVerificationRequired => Error(403, "verifyEmail", exception.Message),
            _ => null
        };
        if (result is null) return false;
        await result.ExecuteAsync(context);
        return true;
    }

    private static IResult Error(int status, string code, string detail) =>
        Results.Problem(detail: detail, statusCode: status, extensions: new Dictionary<string, object?> { ["code"] = code });
}

using System.Security.Claims;

namespace WarframeBuilds.Services;

public static class ModerationAccess
{
    public static bool CanModerate(ClaimsPrincipal user, IConfiguration configuration) =>
        user.Identity?.IsAuthenticated == true &&
        user.FindFirstValue(ClaimTypes.NameIdentifier) is { Length: > 0 } id &&
        string.Equals(id, configuration["Moderation:BuildDeletionUserId"], StringComparison.Ordinal);
}

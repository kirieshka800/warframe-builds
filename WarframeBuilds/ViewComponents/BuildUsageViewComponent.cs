using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using WarframeBuilds.Services;

namespace WarframeBuilds.ViewComponents;

public sealed class BuildUsageViewComponent(BuildQuota quota) : ViewComponent
{
    public async Task<IViewComponentResult> InvokeAsync()
    {
        var user = HttpContext.User;
        var ownerId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (user.Identity?.IsAuthenticated != true || string.IsNullOrEmpty(ownerId))
            return Content(string.Empty);

        return View(await quota.GetUsage(ownerId, HttpContext.RequestAborted));
    }
}

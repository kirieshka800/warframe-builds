using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Data;
using WarframeBuilds.Controllers;

namespace WarframeBuilds.Services;

public sealed class ProfileBanFilter(ApplicationDbContext db) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var http = context.HttpContext;
        var id = http.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (id != null && !(context.Controller is AuthController && context.RouteData.Values["action"] as string == nameof(AuthController.Logout)))
        {
            var ban = await db.Database.SqlQuery<ProfileBan>($"""
                SELECT "UserId", "Reason", "Until" FROM "ProfileBans" WHERE "UserId" = {id} AND "Until" > now()
                """).SingleOrDefaultAsync(http.RequestAborted);
            if (ban != null)
            {
                var controller = (Controller)context.Controller;
                controller.ViewData.Model = ban;
                context.Result = new ViewResult { ViewName = "~/Views/Shared/ProfileBanned.cshtml", ViewData = controller.ViewData, StatusCode = 403 };
                return;
            }
        }
        await next();
    }
}

public sealed class ProfileBan
{
    public string UserId { get; set; } = "";
    public string Reason { get; set; } = "";
    public DateTime Until { get; set; }
}

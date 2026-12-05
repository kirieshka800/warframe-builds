using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Services;

namespace WarframeBuilds.Controllers;

public partial class BuildsController
{
    [Authorize, HttpGet, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Moderation(string? profileId)
    {
        if (!IsModerator) return Forbid();
        var ct = HttpContext.RequestAborted;
        var today = await db.Database.SqlQuery<long>($"""
            SELECT coalesce(sum("Total"), 0)::bigint AS "Value" FROM "DailyBuildTotals"
            WHERE "Day" = (now() AT TIME ZONE 'UTC')::date
            """).SingleAsync(ct);
        var bans = await db.Database.SqlQuery<ProfileBan>($"""
            SELECT "UserId", "Reason", "Until" FROM "ProfileBans" WHERE "Until" > now() ORDER BY "Until"
            """).ToListAsync(ct);
        return View(new ModerationPage(today, quota.DailyTotal, profileId, bans));
    }

    [Authorize, HttpPost]
    public async Task<IActionResult> BanProfile(string? profileId, string? reason, int hours)
    {
        if (!IsModerator) return Forbid();
        profileId = profileId?.Trim();
        reason = reason?.Trim();
        if (string.IsNullOrEmpty(profileId) || profileId.Length > 256 || profileId == OwnerId ||
            string.IsNullOrEmpty(reason) || reason.Length > 500 || hours is < 1 or > 8760)
        {
            TempData["Error"] = "Проверьте ID профиля, причину и срок (1–8760 часов). Модератора заблокировать нельзя.";
            return RedirectToAction(nameof(Moderation), new { profileId });
        }
        var until = DateTime.UtcNow.AddHours(hours);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "ProfileBans" ("UserId", "Reason", "Until") VALUES ({profileId}, {reason}, {until})
            ON CONFLICT ("UserId") DO UPDATE SET "Reason" = excluded."Reason", "Until" = excluded."Until"
            """, HttpContext.RequestAborted);
        TempData["Success"] = "Блокировка сохранена.";
        return RedirectToAction(nameof(Moderation));
    }

    [Authorize, HttpPost]
    public async Task<IActionResult> UnbanProfile(string profileId)
    {
        if (!IsModerator) return Forbid();
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "ProfileBans" WHERE "UserId" = {profileId}""", HttpContext.RequestAborted);
        return RedirectToAction(nameof(Moderation));
    }
}

public sealed record ModerationPage(long Today, int DailyLimit, string? ProfileId, List<ProfileBan> Bans);

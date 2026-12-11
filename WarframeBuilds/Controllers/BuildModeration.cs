using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Services;
using WarframeBuilds.ViewModels;

namespace WarframeBuilds.Controllers;

public partial class BuildsController
{
    [Authorize, HttpGet, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public IActionResult Moderation(string? profileId) => RedirectToAction(nameof(Admin), new { profileId });

    [Authorize, HttpGet("/Admin"), ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Admin(string? profileId, string? guideSearch)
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
        var pending = await db.Database.SqlQuery<ContentReportRow>($"""
            SELECT "Id", "Kind", "TargetId", "TargetTitle", "AuthorId", "Reason", "CreatedAt", "Decision"
            FROM "ContentReports" WHERE "Decision" IS NULL ORDER BY "CreatedAt", "Id" LIMIT 50
            """).ToListAsync(ct);
        var reviewed = await db.Database.SqlQuery<ContentReportRow>($"""
            SELECT "Id", "Kind", "TargetId", "TargetTitle", "AuthorId", "Reason", "CreatedAt", "Decision"
            FROM "ContentReports" WHERE "Decision" IS NOT NULL ORDER BY "ReviewedAt" DESC, "Id" DESC LIMIT 20
            """).ToListAsync(ct);
        guideSearch = guideSearch?.Trim();
        var guides = db.Guides.AsNoTracking();
        if (!string.IsNullOrEmpty(guideSearch))
        {
            if (guideSearch.Length > 150) return BadRequest();
            var term = guideSearch.ToLowerInvariant();
            guides = guides.Where(g => g.Title.ToLower().Contains(term));
        }
        var guideRows = await guides.OrderByDescending(g => g.Id).Take(20)
            .Select(g => new GuideModerationRow(g.Id, g.Title, g.Author)).ToListAsync(ct);
        return View("Moderation", new ModerationPage(today, quota.DailyTotal, profileId, bans, pending, reviewed, guideRows, guideSearch));
    }

    [Authorize, HttpPost("/Admin/ReviewReport")]
    public async Task<IActionResult> ReviewReport(int id, string decision, CancellationToken ct)
    {
        if (!IsModerator) return Forbid();
        if (decision is not ("confirmed" or "dismissed")) return BadRequest();

        var updated = await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE "ContentReports" SET "Decision" = {decision}, "ReviewedAt" = now(), "ReviewerId" = {OwnerId}
            WHERE "Id" = {id} AND "Decision" IS NULL
            """, ct);
        if (updated == 1) TempData["Success"] = "Решение сохранено.";
        else TempData["Error"] = "Жалоба уже рассмотрена или отсутствует.";
        return RedirectToAction(nameof(Admin));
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

public sealed record ModerationPage(long Today, int DailyLimit, string? ProfileId, List<ProfileBan> Bans,
    List<ContentReportRow> Pending, List<ContentReportRow> Reviewed, List<GuideModerationRow> Guides, string? GuideSearch);

public sealed record GuideModerationRow(int Id, string Title, string Author);

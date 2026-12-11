using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Data;
using WarframeBuilds.ViewModels;

namespace WarframeBuilds.Controllers;

[Authorize, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class ReportsController(ApplicationDbContext db) : Controller
{
    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken ct)
    {
        if (User.FindFirstValue(ClaimTypes.NameIdentifier) is not { Length: > 0 } profile) return Forbid();
        var score = await db.Database.SqlQuery<int>($"""
            SELECT greatest(0, 100 - 10 * count(DISTINCT ("Kind", "TargetId")))::int AS "Value"
            FROM "ContentReports" WHERE "AuthorId" = {profile} AND "Decision" = 'confirmed'
            """).SingleAsync(ct);
        var reports = await db.Database.SqlQuery<ContentReportRow>($"""
            SELECT "Id", "Kind", "TargetId", "TargetTitle", "AuthorId", "Reason", "CreatedAt", "Decision"
            FROM "ContentReports" WHERE "ReporterId" = {profile}
            ORDER BY "CreatedAt" DESC, "Id" DESC LIMIT 50
            """).ToListAsync(ct);
        return View(new MyReportsPage(score, reports));
    }

    [HttpPost]
    public async Task<IActionResult> Submit(string kind, int id, string? reason, CancellationToken ct)
    {
        if (User.FindFirstValue(ClaimTypes.NameIdentifier) is not { Length: > 0 } profile) return Forbid();
        if (kind is not ("build" or "guide")) return BadRequest();
        var controller = kind == "build" ? "Builds" : "Guides";
        reason = reason?.Trim();
        if (string.IsNullOrEmpty(reason) || reason.Length > 500)
        {
            TempData["Error"] = "Укажите причину жалобы (до 500 символов).";
            return RedirectToAction("Details", controller, new { id });
        }

        // Snapshot the title and author so a deletion does not erase the moderation record.
        var added = kind == "build"
            ? await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO "ContentReports" ("Kind","TargetId","TargetTitle","AuthorId","ReporterId","Reason")
                SELECT 'build',"Id","Title","UserId",{profile},{reason} FROM "Builds"
                WHERE "Id" = {id} AND "IsPublic" AND "UserId" IS DISTINCT FROM {profile}
                ON CONFLICT ("ReporterId","Kind","TargetId") DO NOTHING
                """, ct)
            : await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO "ContentReports" ("Kind","TargetId","TargetTitle","AuthorId","ReporterId","Reason")
                SELECT 'guide',"Id","Title","UserId",{profile},{reason} FROM "Guides"
                WHERE "Id" = {id} AND "UserId" IS DISTINCT FROM {profile}
                ON CONFLICT ("ReporterId","Kind","TargetId") DO NOTHING
                """, ct);

        if (added == 1) TempData["Success"] = "Жалоба отправлена на проверку.";
        else TempData["Error"] = "Жалоба не отправлена. Возможно, она уже есть или публикация больше недоступна.";
        return RedirectToAction("Details", controller, new { id });
    }
}

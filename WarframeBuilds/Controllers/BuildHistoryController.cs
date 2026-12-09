using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Models;
using WarframeBuilds.Services;

namespace WarframeBuilds.Controllers;

public sealed record VersionSlot(int Index, int? ModId, string? Name, int Rank, string Polarity);
public sealed record VersionConfig(string Title, string? Description, bool HasReactor, int FormasCount,
    string? HelminthAbility, string? ArcaneOne, string? ArcaneTwo, VersionSlot[] Slots)
{
    public Dictionary<string, string?> Fields()
    {
        var fields = new Dictionary<string, string?>
        {
            ["Название"] = Title, ["Описание"] = Description, ["Реактор / катализатор"] = HasReactor ? "Да" : "Нет",
            ["Формы"] = FormasCount.ToString(), ["Гельминт"] = HelminthAbility,
            ["Мистификатор 1"] = ArcaneOne, ["Мистификатор 2"] = ArcaneTwo
        };
        foreach (var slot in Slots)
            fields[$"Слот {slot.Index + 1}"] = $"{slot.Name ?? "Пусто"} · ранг {slot.Rank} · {slot.Polarity}";
        return fields;
    }
}

public sealed class VersionStamp
{
    public int Number { get; set; }
    public DateTime SavedAt { get; set; }
}
public sealed class HistoryNode
{
    public int BuildId { get; set; }
    public int Number { get; set; }
    public DateTime SavedAt { get; set; }
    public string Key => $"{BuildId}:{Number}";
}
public sealed class HistoryBranch
{
    public int BuildId { get; set; }
    public int RootBuildId { get; set; }
    public int? SourceBuildId { get; set; }
    public int SourceNumber { get; set; }
    public string Label { get; set; } = "";
}
public sealed record HistoryPage(Build Build, List<HistoryNode> Versions, List<HistoryBranch> Branches,
    HistoryNode From, HistoryNode To, Dictionary<string,string?> Left, Dictionary<string,string?> Right)
{
    public string Label(int id) => Branches.FirstOrDefault(b => b.BuildId == id)?.Label ?? "Основная";
}

public partial class BuildsController
{
    private async Task<VersionConfig?> Snapshot(int id, int number)
    {
        var json = await db.Database.SqlQuery<string>($"""
            SELECT "Snapshot"::text AS "Value" FROM "BuildVersions" WHERE "BuildId" = {id} AND "Number" = {number}
            """).SingleOrDefaultAsync();
        return json == null ? null : JsonSerializer.Deserialize<VersionConfig>(json);
    }

    private async Task<int> HistoryRoot(int id)
    {
        var root = await db.Database.SqlQuery<int>($"""
            SELECT "RootBuildId" AS "Value" FROM "BuildBranches" WHERE "BuildId" = {id}
            """).SingleOrDefaultAsync();
        return root == 0 ? id : root;
    }

    [Authorize, HttpGet, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> History(int id, int? from, int? to, string? baseline, string? target)
    {
        var root = await HistoryRoot(id);
        var build = await db.Builds.AsNoTracking().SingleOrDefaultAsync(b => b.Id == root && b.UserId == OwnerId);
        if (build == null) return NotFound();
        var owner = OwnerId;
        var branches = await db.Database.SqlQuery<HistoryBranch>($"""
            SELECT h.* FROM "BuildBranches" h JOIN "Builds" b ON b."Id" = h."BuildId"
            WHERE h."RootBuildId" = {root} AND b."UserId" = {owner}
            ORDER BY h."BuildId"
            """).ToListAsync();
        var ids = branches.Select(b => b.BuildId).Append(root).ToArray();
        if (!ids.Contains(id)) return NotFound();
        var versions = await db.Database.SqlQuery<HistoryNode>($"""
            SELECT v."BuildId", v."Number", v."SavedAt" FROM "BuildVersions" v
            WHERE v."BuildId" = ANY({ids}) ORDER BY v."BuildId", v."Number"
            """).ToListAsync();
        var current = versions.Where(v => v.BuildId == id).ToList();
        if (current.Count == 0) return NotFound();
        var previous = current.Count > 1 ? current[^2] : current[^1];
        var origin = branches.FirstOrDefault(v => v.BuildId == id);
        if (current.Count == 1 && origin?.SourceBuildId is int source)
            previous = versions.FirstOrDefault(v => v.BuildId == source && v.Number == origin.SourceNumber) ?? previous;
        var left = baseline is null && from is null ? previous :
            versions.Find(v => v.Key == (baseline ?? $"{id}:{from}"));
        var right = target is null && to is null ? current[^1] :
            versions.Find(v => v.Key == (target ?? $"{id}:{to}"));
        if (left == null || right == null) return NotFound();
        var a = await Snapshot(left.BuildId, left.Number);
        var b = await Snapshot(right.BuildId, right.Number);
        if (a == null || b == null) return NotFound();
        return View(new HistoryPage(build, versions, branches, left, right, a.Fields(), b.Fields()));
    }

    // Serialize fork creation and deletion within a history, including the source check.
    private Task<int> LockHistory(int root, string owner, CancellationToken ct) =>
        db.Database.SqlQuery<int>($"""
            SELECT "Id" AS "Value" FROM "Builds"
            WHERE "Id" = {root} AND "UserId" = {owner} FOR UPDATE
            """).SingleOrDefaultAsync(ct);

    [Authorize, HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteBranch(int id)
    {
        var owner = OwnerId;
        var ct = HttpContext.RequestAborted;
        var root = await HistoryRoot(id);
        if (root == id) return NotFound();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        if (await LockHistory(root, owner, ct) == 0) return NotFound();
        var branch = await db.Builds.SingleOrDefaultAsync(b => b.Id == id && b.UserId == owner, ct);
        if (branch == null || await HistoryRoot(id) != root) return NotFound();
        var hasChildren = await db.Database.SqlQuery<bool>($"""
            SELECT EXISTS (SELECT 1 FROM "BuildBranches" WHERE "SourceBuildId" = {id}) AS "Value"
            """).SingleAsync(ct);
        if (hasChildren)
        {
            TempData["Error"] = "У этой ветки есть дочерние ветки. Сначала удалите их.";
            return RedirectToAction(nameof(History), new { id = root });
        }

        db.Builds.Remove(branch);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        TempData["Success"] = "Ветка и её история удалены.";
        return RedirectToAction(nameof(History), new { id = root });
    }

    [Authorize, HttpPost]
    public async Task<IActionResult> CreateBranch(int id, int number, string? label)
    {
        var owner = OwnerId;
        var ct = HttpContext.RequestAborted;
        var root = await HistoryRoot(id);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        if (await LockHistory(root, owner, ct) == 0) return NotFound();
        var source = await db.Builds.AsNoTracking().SingleOrDefaultAsync(b => b.Id == id && b.UserId == owner, ct);
        if (source == null || await HistoryRoot(id) != root) return NotFound();
        label = label?.Trim();
        if (string.IsNullOrEmpty(label) || label.Length > 60)
        {
            TempData["Error"] = "Введите название ветки (до 60 символов).";
            return RedirectToAction(nameof(History), new { id, to = number });
        }
        var snapshot = await Snapshot(id, number);
        if (snapshot == null) return NotFound();

        var modIds = snapshot.Slots.Where(s => s.ModId.HasValue).Select(s => s.ModId!.Value).Distinct().ToArray();
        if (await db.Mods.CountAsync(m => modIds.Contains(m.Id)) != modIds.Length)
        {
            TempData["Error"] = "Некоторые моды этой версии больше недоступны. Выберите другую версию.";
            return RedirectToAction(nameof(History), new { id, to = number });
        }

        var branch = new Build
        {
            Title = label, Description = snapshot.Description, HasReactor = snapshot.HasReactor,
            FormasCount = snapshot.FormasCount, HelminthAbility = snapshot.HelminthAbility,
            ArcaneOne = snapshot.ArcaneOne, ArcaneTwo = snapshot.ArcaneTwo,
            WarframeId = source.WarframeId, WeaponId = source.WeaponId, IsPublic = false,
            UserId = owner, AuthorName = User.Identity?.Name ?? "Tenno",
            BuildMods = snapshot.Slots.Select(s => new BuildMod
            {
                SlotIndex = s.Index, ModId = s.ModId, CurrentRank = s.Rank, SlotPolarity = s.Polarity
            }).ToList()
        };

        var error = await quota.SaveNew(branch, ct);
        if (error != null)
        {
            TempData["Error"] = error;
            return RedirectToAction(nameof(History), new { id, to = number });
        }
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "BuildBranches" ("BuildId","RootBuildId","SourceBuildId","SourceNumber","Label")
            VALUES ({branch.Id}, {root}, {id}, {number}, {label})
            """, ct);
        await tx.CommitAsync(ct);
        TempData["Success"] = $"Ветка «{label}» создана. Основная сборка не изменилась.";
        return RedirectToAction(nameof(History), new { id = branch.Id });
    }

    [Authorize, HttpPost]
    public async Task<IActionResult> Restore(int id, int number, DateTime version)
    {
        var build = await FullBuilds.SingleOrDefaultAsync(b => b.Id == id && b.UserId == OwnerId);
        if (build == null) return NotFound();
        if (version != build.UpdatedAt) return Conflict("Сборка изменилась. Обновите историю.");
        var snapshot = await Snapshot(id, number);
        if (snapshot == null) return NotFound();
        build.Title = snapshot.Title;
        build.Description = snapshot.Description;
        build.HelminthAbility = snapshot.HelminthAbility;
        build.HasReactor = snapshot.HasReactor;
        var slots = ModCompatibility.ValidSlots(build).Select(index =>
        {
            var slot = snapshot.Slots.SingleOrDefault(s => s.Index == index);
            return new DraftSlot(index, slot?.ModId ?? 0, slot?.Rank ?? 0, slot?.Polarity ?? "None");
        }).ToList();
        var result = await ApplyDraft(build, new DraftRequest(version, slots, true, snapshot.FormasCount,
            [snapshot.ArcaneOne, snapshot.ArcaneTwo]));
        if (result is BadRequestObjectResult error)
        {
            TempData["Error"] = $"Версия не восстановлена. {error.Value}";
            return RedirectToAction(nameof(History), new { id });
        }
        if (result is not JsonResult) return result;
        TempData["Success"] = $"Версия №{number} восстановлена как новая версия.";
        return RedirectToAction(nameof(History), new { id });
    }
}

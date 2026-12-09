using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Models;
using WarframeBuilds.Services;

namespace WarframeBuilds.Controllers;

public partial class BuildsController
{
    public sealed record DraftSlot(int Index, int ModId, int Rank, string Polarity);
    public sealed record DraftRequest(DateTime Version, List<DraftSlot> Slots, bool Save, int? FormasCount, string?[]? Arcanes);

    public sealed record EditorPlanRequest(DateTime Version, string Goal, int MaxFormas, string?[]? Arcanes);

    [HttpPost, Authorize]
    public async Task<IActionResult> EditorPlan(int id, [FromBody] EditorPlanRequest? input)
    {
        var build = await FullBuilds.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id);
        if (build == null) return NotFound();
        if (!Owns(build)) return Forbid();
        if (input == null || !ModelState.IsValid || input.MaxFormas is < 0 or > 8 ||
            input.Goal == null || !AutoBuildPlanner.Goals(build.IsWeapon).ContainsKey(input.Goal))
            return BadRequest("Выберите цель и бюджет от 0 до 8 форм.");
        if (input.Version != build.UpdatedAt)
            return Conflict("Билд изменился в другой вкладке. Обновите страницу.");

        var catalog = await db.Mods.AsNoTracking().OrderBy(mod => mod.Id).ToListAsync();
        var plan = AutoBuildPlanner.Plan(build, catalog, input.Goal, input.MaxFormas);
        if (!plan.Build.BuildMods.Any(slot => slot.ModId.HasValue))
            return BadRequest("В каталоге мало данных для подбора. Проверьте доступные моды.");

        var arcanes = input.Arcanes ?? new[] { build.ArcaneOne, build.ArcaneTwo };
        if (arcanes.Length != 2 || !ArcaneCatalog.Valid(build, arcanes[0], arcanes[1]))
            return BadRequest("Проверьте совместимость и повторы мистификаторов.");
        plan.Build.ArcaneOne = arcanes[0];
        plan.Build.ArcaneTwo = arcanes[1];

        var slots = ModCompatibility.ValidSlots(build).Select(index =>
        {
            var slot = plan.Build.BuildMods.FirstOrDefault(mod => mod.SlotIndex == index);
            return new DraftSlot(index, slot?.ModId ?? 0, slot?.CurrentRank ?? 0, slot?.SlotPolarity ?? "None");
        });
        return Json(new { slots, stats = BuildCalculator.Calculate(plan.Build), plan.Build.FormasCount, plan.Notes });
    }

    [HttpPost, Authorize]
    public async Task<IActionResult> Draft(int id, [FromBody] DraftRequest? input)
    {
        var build = await FullBuilds.FirstOrDefaultAsync(b => b.Id == id);
        if (build == null) return NotFound();
        if (!Owns(build)) return Forbid();
        if (!ModelState.IsValid || input?.Slots == null || input.Slots.Any(slot => slot == null)) return BadRequest("Некорректный черновик.");
        return await ApplyDraft(build, input);
    }

    private async Task<IActionResult> ApplyDraft(Build build, DraftRequest input)
    {
        if (input.Version != build.UpdatedAt)
            return Conflict("Билд изменился в другой вкладке. Обновите страницу.");

        if (input.FormasCount is < 0 or > 100) return BadRequest("Недопустимое количество форм.");
        if (input.Arcanes != null && (input.Arcanes.Length != 2 ||
            !ArcaneCatalog.Valid(build, input.Arcanes[0], input.Arcanes[1])))
            return BadRequest("Проверьте совместимость и повторы арканов.");

        var validSlots = ModCompatibility.ValidSlots(build);
        if (input.Slots.Count != validSlots.Length ||
            !input.Slots.Select(slot => slot.Index).Order().SequenceEqual(validSlots.Order()))
            return BadRequest("Некорректный набор слотов.");

        var ids = input.Slots.Select(slot => slot.ModId).Where(modId => modId != 0).Distinct().ToArray();
        var mods = await db.Mods.Where(mod => ids.Contains(mod.Id)).ToDictionaryAsync(mod => mod.Id);
        var families = new HashSet<string>();
        var configuration = new List<BuildMod>();
        foreach (var slot in input.Slots)
        {
            if (!ModCompatibility.Polarities.Contains(slot.Polarity) ||
                (slot.Polarity == "Universal" && slot.Index != 8))
                return BadRequest("Полярность недоступна для этого слота.");

            mods.TryGetValue(slot.ModId, out var mod);
            if (slot.ModId != 0 && (mod == null || slot.Rank < 0 || slot.Rank > mod.MaxRank ||
                !ModCompatibility.CanEquip(build, mod, slot.Index) || !families.Add(ModCompatibility.Family(mod))))
                return BadRequest("Проверьте совместимость, ранг и повторяющиеся моды.");
            if (mod == null && slot.Rank != 0) return BadRequest("Пустой слот не может иметь ранг.");
            configuration.Add(new BuildMod
            {
                SlotIndex = slot.Index, ModId = mod?.Id, Mod = mod,
                CurrentRank = slot.Rank, SlotPolarity = slot.Polarity
            });
        }

        var draft = new Build
        {
            WarframeId = build.WarframeId, Warframe = build.Warframe,
            WeaponId = build.WeaponId, Weapon = build.Weapon,
            HasReactor = build.HasReactor, BuildMods = configuration,
            ArcaneOne = input.Arcanes == null ? build.ArcaneOne : input.Arcanes[0],
            ArcaneTwo = input.Arcanes == null ? build.ArcaneTwo : input.Arcanes[1]
        };
        var stats = BuildCalculator.Calculate(draft);
        if (!input.Save) return Json(stats);
        if (stats.UsedCapacity > stats.Capacity) return BadRequest("Черновик превышает вместимость.");

        foreach (var candidate in configuration)
        {
            var slot = build.BuildMods.SingleOrDefault(existing => existing.SlotIndex == candidate.SlotIndex);
            if (slot == null)
            {
                if (candidate.ModId == null && candidate.SlotPolarity == "None") continue;
                slot = new BuildMod { SlotIndex = candidate.SlotIndex };
                build.BuildMods.Add(slot);
            }

            slot.ModId = candidate.ModId;
            slot.Mod = candidate.Mod;
            slot.CurrentRank = candidate.CurrentRank;
            slot.SlotPolarity = candidate.SlotPolarity;
        }

        if (input.FormasCount.HasValue) build.FormasCount = input.FormasCount.Value;
        if (input.Arcanes != null)
        {
            build.ArcaneOne = input.Arcanes[0];
            build.ArcaneTwo = input.Arcanes[1];
        }
        var now = DateTime.UtcNow;
        build.UpdatedAt = new DateTime(Math.Max(now.Ticks - now.Ticks % 10, build.UpdatedAt.Ticks + 10), DateTimeKind.Utc);
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException error) when (error is DbUpdateConcurrencyException ||
            error.InnerException is Npgsql.PostgresException { SqlState: "23505" })
        {
            return Conflict("Билд изменился в другой вкладке. Обновите страницу.");
        }
        return Json(new { version = build.UpdatedAt, stats });
    }
}

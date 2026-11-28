using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Models;
using WarframeBuilds.Services;

namespace WarframeBuilds.Controllers;

public partial class BuildsController
{
    public sealed record DraftSlot(int Index, int ModId, int Rank, string Polarity);
    public sealed record DraftRequest(DateTime Version, List<DraftSlot> Slots, bool Save);

    [HttpPost, Authorize]
    public async Task<IActionResult> Draft(int id, [FromBody] DraftRequest? input)
    {
        var build = await FullBuilds.FirstOrDefaultAsync(b => b.Id == id);
        if (build == null) return NotFound();
        if (!Owns(build)) return Forbid();
        if (!ModelState.IsValid || input?.Slots == null || input.Slots.Any(slot => slot == null)) return BadRequest("Некорректный черновик.");
        if (input.Version != build.UpdatedAt)
            return Conflict("Билд изменился в другой вкладке. Обновите страницу.");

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
            HasReactor = build.HasReactor, BuildMods = configuration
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

        var now = DateTime.UtcNow;
        build.UpdatedAt = now.AddTicks(-(now.Ticks % 10));
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict("Билд изменился в другой вкладке. Обновите страницу.");
        }
        return Json(new { version = build.UpdatedAt, stats });
    }
}

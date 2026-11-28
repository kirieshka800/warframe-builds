using Microsoft.EntityFrameworkCore;
using WarframeBuilds.Data;
using WarframeBuilds.Models;

namespace WarframeBuilds.Services;

public sealed class BuildQuota(ApplicationDbContext db, IConfiguration configuration)
{
    public int PerProfile => Math.Max(1, configuration.GetValue("BuildLimits:PerProfile", 100));
    public int DailyPerProfile => Math.Max(1, configuration.GetValue("BuildLimits:DailyPerProfile", 20));
    public int DailyTotal => Math.Max(1, configuration.GetValue("BuildLimits:DailyTotal", 500));

    // All writers and resets share a transaction lock, including across app instances.
    private Task Lock(CancellationToken ct) =>
        db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(913224, 1)", ct);

    public async Task<string?> SaveNew(Build build, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(build.UserId)) return "Войдите в профиль, чтобы создать сборку.";

        // Legacy auto-pick holds its own transaction while validating catalog data.
        await using var transaction = db.Database.CurrentTransaction == null
            ? await db.Database.BeginTransactionAsync(ct)
            : null;
        await Lock(ct);

        if (await db.Builds.CountAsync(b => b.UserId == build.UserId, ct) >= PerProfile)
            return $"В профиле уже есть {PerProfile} сборок. Освободите место в разделе «Мои билды».";

        var day = DateTime.UtcNow.Date;
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            DELETE FROM "BuildCreationEvents" WHERE "Day" < {day}
            """, ct);

        var total = await db.Database.SqlQuery<int>($"""
            SELECT COUNT(*)::int AS "Value" FROM "BuildCreationEvents" WHERE "Day" = {day}
            """).SingleAsync(ct);
        if (total >= DailyTotal) return "Общий дневной лимит исчерпан. Попробуйте после полуночи UTC.";

        var personal = await db.Database.SqlQuery<int>($"""
            SELECT COUNT(*)::int AS "Value" FROM "BuildCreationEvents" WHERE "Day" = {day} AND "UserId" = {build.UserId}
            """).SingleAsync(ct);
        if (personal >= DailyPerProfile)
            return $"Дневной лимит профиля исчерпан ({DailyPerProfile}). Попробуйте после полуночи UTC.";

        db.Builds.Add(build);
        await db.SaveChangesAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "BuildCreationEvents" ("Day", "UserId") VALUES ({day}, {build.UserId})
            """, ct);
        if (transaction != null) await transaction.CommitAsync(ct);
        return null;
    }

    public async Task ResetDaily(CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await Lock(ct);
        await db.Database.ExecuteSqlRawAsync("""DELETE FROM "BuildCreationEvents" """, ct);
        await transaction.CommitAsync(ct);
    }
}

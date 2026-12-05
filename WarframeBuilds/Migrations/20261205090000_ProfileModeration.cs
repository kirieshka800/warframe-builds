using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using WarframeBuilds.Data;

namespace WarframeBuilds.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261205090000_ProfileModeration")]
public sealed class ProfileModeration : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE TABLE "ProfileBans" (
            "UserId" text PRIMARY KEY, "Reason" text NOT NULL, "Until" timestamptz NOT NULL
        );
        CREATE TABLE "DailyBuildTotals" ("Day" date PRIMARY KEY, "Total" bigint NOT NULL);
        INSERT INTO "DailyBuildTotals"
        SELECT (now() AT TIME ZONE 'UTC')::date, greatest(
            (SELECT count(*) FROM "BuildCreationEvents" WHERE "Day" = date_trunc('day', now(), 'UTC')),
            (SELECT count(*) FROM "Builds" WHERE "CreatedAt" >= date_trunc('day', now(), 'UTC'))
        );
        CREATE FUNCTION count_build_created() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            INSERT INTO "DailyBuildTotals" VALUES ((NEW."CreatedAt" AT TIME ZONE 'UTC')::date, 1)
            ON CONFLICT ("Day") DO UPDATE SET "Total" = "DailyBuildTotals"."Total" + 1;
            RETURN NEW;
        END $$;
        CREATE TRIGGER build_created AFTER INSERT ON "Builds"
        FOR EACH ROW EXECUTE FUNCTION count_build_created();
        """);

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        DROP TRIGGER build_created ON "Builds";
        DROP FUNCTION count_build_created();
        DROP TABLE "DailyBuildTotals", "ProfileBans";
        """);
}

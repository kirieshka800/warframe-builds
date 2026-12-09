using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using WarframeBuilds.Data;

namespace WarframeBuilds.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261205120000_BuildHistory")]
public sealed class BuildHistory : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE TABLE "BuildVersions" (
            "BuildId" integer NOT NULL REFERENCES "Builds"("Id") ON DELETE CASCADE,
            "Number" integer NOT NULL,
            "SavedAt" timestamptz NOT NULL,
            "Snapshot" jsonb NOT NULL,
            PRIMARY KEY ("BuildId", "Number")
        );

        CREATE FUNCTION record_build_version(build_id integer) RETURNS void LANGUAGE sql AS $$
            INSERT INTO "BuildVersions"
            SELECT b."Id", coalesce((SELECT max(v."Number") FROM "BuildVersions" v WHERE v."BuildId" = b."Id"), 0) + 1,
                b."UpdatedAt", jsonb_build_object(
                    'Title', b."Title", 'Description', b."Description", 'HasReactor', b."HasReactor",
                    'FormasCount', b."FormasCount", 'HelminthAbility', b."HelminthAbility",
                    'ArcaneOne', b."ArcaneOne", 'ArcaneTwo', b."ArcaneTwo",
                    'Slots', coalesce((SELECT jsonb_agg(jsonb_build_object(
                        'Index', s."SlotIndex", 'ModId', s."ModId", 'Name', m."Name",
                        'Rank', s."CurrentRank", 'Polarity', s."SlotPolarity") ORDER BY s."SlotIndex")
                        FROM "BuildMods" s LEFT JOIN "Mods" m ON m."Id" = s."ModId"
                        WHERE s."BuildId" = b."Id" AND (s."ModId" IS NOT NULL OR s."SlotPolarity" <> 'None')), '[]'::jsonb))
            FROM "Builds" b WHERE b."Id" = build_id;
        $$;

        -- Block saves during backfill so every existing build starts with a consistent snapshot.
        LOCK TABLE "Builds" IN SHARE ROW EXCLUSIVE MODE;
        SELECT record_build_version("Id") FROM "Builds";
        CREATE FUNCTION record_saved_build() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            PERFORM record_build_version(NEW."Id");
            RETURN NULL;
        END $$;
        -- Slot writes can follow the parent write. Capture the final transactional state.
        CREATE CONSTRAINT TRIGGER build_version_saved AFTER INSERT OR UPDATE OF "UpdatedAt" ON "Builds"
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION record_saved_build();
        """);

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        DROP TRIGGER build_version_saved ON "Builds";
        DROP FUNCTION record_saved_build();
        DROP FUNCTION record_build_version(integer);
        DROP TABLE "BuildVersions";
        """);
}

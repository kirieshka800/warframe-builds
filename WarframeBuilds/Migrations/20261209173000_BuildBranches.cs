using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using WarframeBuilds.Data;

namespace WarframeBuilds.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261209173000_BuildBranches")]
public sealed class BuildBranches : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE TABLE "BuildBranches" (
            "BuildId" integer PRIMARY KEY REFERENCES "Builds"("Id") ON DELETE CASCADE,
            "RootBuildId" integer NOT NULL REFERENCES "Builds"("Id") ON DELETE CASCADE,
            "SourceBuildId" integer,
            "SourceNumber" integer NOT NULL CHECK ("SourceNumber" > 0),
            "Label" varchar(60) NOT NULL,
            CHECK ("BuildId" <> "RootBuildId"),
            FOREIGN KEY ("SourceBuildId", "SourceNumber") REFERENCES "BuildVersions"("BuildId", "Number")
                ON DELETE SET NULL ("SourceBuildId")
        );
        CREATE INDEX "IX_BuildBranches_RootBuildId" ON "BuildBranches" ("RootBuildId");
        """);

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        DROP TABLE "BuildBranches";
        """);
}

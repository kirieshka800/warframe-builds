using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using WarframeBuilds.Data;

namespace WarframeBuilds.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261128210000_BuildCreationEvents")]
public sealed class BuildCreationEvents : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql("""
            CREATE TABLE "BuildCreationEvents" (
                "Day" timestamp with time zone NOT NULL,
                "UserId" text NOT NULL
            );
            CREATE INDEX "IX_BuildCreationEvents_Day_UserId" ON "BuildCreationEvents" ("Day", "UserId");
            """);

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql("""DROP TABLE "BuildCreationEvents" """);
}

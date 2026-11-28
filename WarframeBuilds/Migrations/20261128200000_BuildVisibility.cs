using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using WarframeBuilds.Data;

namespace WarframeBuilds.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261128200000_BuildVisibility")]
public sealed class BuildVisibility : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>("IsPublic", "Builds", type: "boolean", nullable: false, defaultValue: false);
        migrationBuilder.Sql("""UPDATE "Builds" SET "IsPublic" = TRUE""");
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropColumn("IsPublic", "Builds");
}

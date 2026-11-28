using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using WarframeBuilds.Data;

namespace WarframeBuilds.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261128190000_BuildArcanes")]
public sealed class BuildArcanes : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>("ArcaneOne", "Builds", type: "text", nullable: true);
        migrationBuilder.AddColumn<string>("ArcaneTwo", "Builds", type: "text", nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn("ArcaneOne", "Builds");
        migrationBuilder.DropColumn("ArcaneTwo", "Builds");
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LifeFlow.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WorkspaceSynchronization : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<byte[]>(
                name: "SyncStamp",
                table: "Tasks",
                type: "rowversion",
                rowVersion: true,
                nullable: false);

            migrationBuilder.AddColumn<byte[]>(
                name: "SyncStamp",
                table: "Spaces",
                type: "rowversion",
                rowVersion: true,
                nullable: false);

            migrationBuilder.CreateTable(
                name: "SyncReceipts",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OperationId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Fingerprint = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    Result = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SyncReceipts", x => new { x.UserId, x.OperationId });
                    table.ForeignKey(
                        name: "FK_SyncReceipts_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Tasks_UserId_SyncStamp",
                table: "Tasks",
                columns: new[] { "UserId", "SyncStamp" });

            migrationBuilder.CreateIndex(
                name: "IX_Spaces_UserId_SyncStamp",
                table: "Spaces",
                columns: new[] { "UserId", "SyncStamp" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SyncReceipts");

            migrationBuilder.DropIndex(
                name: "IX_Tasks_UserId_SyncStamp",
                table: "Tasks");

            migrationBuilder.DropIndex(
                name: "IX_Spaces_UserId_SyncStamp",
                table: "Spaces");

            migrationBuilder.DropColumn(
                name: "SyncStamp",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "SyncStamp",
                table: "Spaces");
        }
    }
}

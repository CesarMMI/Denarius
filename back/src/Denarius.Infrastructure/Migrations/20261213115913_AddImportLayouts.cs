using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Denarius.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddImportLayouts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ImportLayouts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    DefaultCategoryId = table.Column<Guid>(type: "uuid", nullable: true),
                    DefaultAccountId = table.Column<Guid>(type: "uuid", nullable: true),
                    SkippedLines = table.Column<int>(type: "integer", nullable: false),
                    HasHeader = table.Column<bool>(type: "boolean", nullable: false),
                    InvertSign = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ImportLayouts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ImportLayouts_Accounts_DefaultAccountId",
                        column: x => x.DefaultAccountId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_ImportLayouts_Categories_DefaultCategoryId",
                        column: x => x.DefaultCategoryId,
                        principalTable: "Categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "DelimitedTextImportLayouts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Separator = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                    ColumnCount = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DelimitedTextImportLayouts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DelimitedTextImportLayouts_ImportLayouts_Id",
                        column: x => x.Id,
                        principalTable: "ImportLayouts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ImportLayoutFields",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    Destination = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    DateFormat = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: true),
                    ValueFormat = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: true),
                    ImportLayoutId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ImportLayoutFields", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ImportLayoutFields_ImportLayouts_ImportLayoutId",
                        column: x => x.ImportLayoutId,
                        principalTable: "ImportLayouts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ImportLayoutFields_ImportLayoutId",
                table: "ImportLayoutFields",
                column: "ImportLayoutId");

            migrationBuilder.CreateIndex(
                name: "IX_ImportLayouts_DefaultAccountId",
                table: "ImportLayouts",
                column: "DefaultAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_ImportLayouts_DefaultCategoryId",
                table: "ImportLayouts",
                column: "DefaultCategoryId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DelimitedTextImportLayouts");

            migrationBuilder.DropTable(
                name: "ImportLayoutFields");

            migrationBuilder.DropTable(
                name: "ImportLayouts");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denarius.Infrastructure.Migrations
{
    /// <summary>
    /// Creates the accounts and makes every transaction belong to one. The transactions that already exist go to a
    /// "Conta principal", created only when there are any.
    /// </summary>
    /// <remarks>
    /// <see cref="Down"/> keeps every transaction, with the same data, but drops the accounts, including the ones created
    /// afterwards, and which account each transaction belonged to: that cannot be restored by applying it again.
    /// </remarks>
    public partial class AddAccounts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Accounts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Color = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Accounts", x => x.Id);
                });

            // Nullable at first, so the existing rows never hold an id that points to no account.
            migrationBuilder.AddColumn<Guid>(
                name: "AccountId",
                table: "Transactions",
                type: "uuid",
                nullable: true);

            migrationBuilder.Sql("""
                INSERT INTO "Accounts" ("Id", "Name", "Color", "CreatedAt", "UpdatedAt")
                SELECT gen_random_uuid(), 'Conta principal', '#607D8B', now(), now()
                WHERE EXISTS (SELECT 1 FROM "Transactions");

                UPDATE "Transactions" SET "AccountId" = (SELECT "Id" FROM "Accounts" LIMIT 1);
                """);

            migrationBuilder.AlterColumn<Guid>(
                name: "AccountId",
                table: "Transactions",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Transactions_AccountId",
                table: "Transactions",
                column: "AccountId");

            migrationBuilder.AddForeignKey(
                name: "FK_Transactions_Accounts_AccountId",
                table: "Transactions",
                column: "AccountId",
                principalTable: "Accounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Transactions_Accounts_AccountId",
                table: "Transactions");

            migrationBuilder.DropIndex(
                name: "IX_Transactions_AccountId",
                table: "Transactions");

            migrationBuilder.DropColumn(
                name: "AccountId",
                table: "Transactions");

            migrationBuilder.DropTable(
                name: "Accounts");
        }
    }
}

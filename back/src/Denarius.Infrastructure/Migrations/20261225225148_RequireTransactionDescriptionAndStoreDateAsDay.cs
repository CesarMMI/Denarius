using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Denarius.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class RequireTransactionDescriptionAndStoreDateAsDay : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Written by hand. A transaction with no description, or only white space, takes the name of its category, as it is
            // now. The second argument of btrim lists the characters char.IsWhiteSpace accepts, the ones the rule of the
            // description removes. UpdatedAt stays: the user did not edit the transaction.
            migrationBuilder.Sql("""
                UPDATE "Transactions" AS t SET "Description" = c."Name"
                FROM "Categories" AS c
                WHERE c."Id" = t."CategoryId"
                  AND btrim(coalesce(t."Description", ''), U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000') = '';
                """);

            // The default conversion of the date would use the time zone of the session and change the day (in
            // America/Sao_Paulo, midnight UTC is the day before). LEAST covers a date stored as infinity, how the last day
            // of the calendar used to be saved.
            migrationBuilder.Sql("""
                ALTER TABLE "Transactions"
                    ALTER COLUMN "Description" SET NOT NULL,
                    ALTER COLUMN "Date" TYPE date USING LEAST(("Date" AT TIME ZONE 'UTC')::date, DATE '9999-12-31');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Each day goes back to its midnight in UTC, and the description accepts null again. Two things are not
            // recovered: which descriptions were filled by Up (they cannot be told from the typed ones) and the time the old
            // dates had. They only come back by restoring the copy made with pg_dump before applying the migration.
            migrationBuilder.Sql("""
                ALTER TABLE "Transactions"
                    ALTER COLUMN "Description" DROP NOT NULL,
                    ALTER COLUMN "Date" TYPE timestamp with time zone USING ("Date"::timestamp AT TIME ZONE 'UTC');
                """);
        }
    }
}

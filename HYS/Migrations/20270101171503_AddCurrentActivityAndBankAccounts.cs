using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddCurrentActivityAndBankAccounts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "FAALIYETID",
                table: "CurrentAccounts",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CurrentBankAccounts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CurrentId = table.Column<int>(type: "int", nullable: false),
                    BankDefinitionId = table.Column<int>(type: "int", nullable: false),
                    BranchName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    AccountNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    Iban = table.Column<string>(type: "nvarchar(34)", maxLength: 34, nullable: true),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: true),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CurrentBankAccounts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CurrentBankAccounts_CurrentAccounts_CurrentId",
                        column: x => x.CurrentId,
                        principalTable: "CurrentAccounts",
                        principalColumn: "ID",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_CurrentBankAccounts_FinanceDefinitions_BankDefinitionId",
                        column: x => x.BankDefinitionId,
                        principalTable: "FinanceDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CurrentAccounts_FAALIYETID",
                table: "CurrentAccounts",
                column: "FAALIYETID");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentBankAccounts_BankDefinitionId",
                table: "CurrentBankAccounts",
                column: "BankDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentBankAccounts_CurrentId",
                table: "CurrentBankAccounts",
                column: "CurrentId",
                unique: true,
                filter: "[IsDefault] = 1");

            migrationBuilder.AddForeignKey(
                name: "FK_CurrentAccounts_CurrentDefinitions_FAALIYETID",
                table: "CurrentAccounts",
                column: "FAALIYETID",
                principalTable: "CurrentDefinitions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CurrentAccounts_CurrentDefinitions_FAALIYETID",
                table: "CurrentAccounts");

            migrationBuilder.DropTable(
                name: "CurrentBankAccounts");

            migrationBuilder.DropIndex(
                name: "IX_CurrentAccounts_FAALIYETID",
                table: "CurrentAccounts");

            migrationBuilder.DropColumn(
                name: "FAALIYETID",
                table: "CurrentAccounts");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddEntityAttachmentDefaultIcon : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsDefaultIcon",
                table: "EntityAttachments",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_EntityAttachments_OwnerType_OwnerId_IsDefaultIcon",
                table: "EntityAttachments",
                columns: new[] { "OwnerType", "OwnerId", "IsDefaultIcon" },
                unique: true,
                filter: "[IsDefaultIcon] = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_EntityAttachments_OwnerType_OwnerId_IsDefaultIcon",
                table: "EntityAttachments");

            migrationBuilder.DropColumn(
                name: "IsDefaultIcon",
                table: "EntityAttachments");
        }
    }
}

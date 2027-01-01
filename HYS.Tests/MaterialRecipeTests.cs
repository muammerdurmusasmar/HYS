using HYS.Controllers;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class MaterialRecipeTests
{
    [TestMethod]
    public async Task SavingRecipeWritesRecipeLinesAndAuditLog()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateSchemaAsync(db);
        db.Items.AddRange(
            new Item { Id = 1, Code = "MAMUL-1", Name = "Mamül 1", Category = "Mamül", Unit = "Adet", IsActive = true },
            new Item { Id = 2, Code = "YARI-1", Name = "Yarı Mamül 1", Category = "Yarı Mamül", Unit = "Adet", IsActive = true });
        db.MaterialRecipes.Add(new MaterialRecipe { Id = 1, OutputItemId = 2, Name = "Alt reçete", OutputQuantity = 1, IsActive = true });
        await db.SaveChangesAsync();

        var controller = new MaterialRecipesController(db);
        var result = await controller.SaveByItem(
            1,
            new SaveMaterialRecipeRequest(
                "Mamül reçetesi",
                1,
                true,
                [new SaveMaterialRecipeLineRequest(2, 2.5m, "Kg")]),
            CancellationToken.None);

        Assert.IsInstanceOfType(result.Result, typeof(OkObjectResult));
        Assert.AreEqual(2, await db.MaterialRecipes.CountAsync());
        Assert.AreEqual(1, await db.MaterialRecipeLines.CountAsync());
        Assert.IsTrue(await db.AuditLogs.AnyAsync(log =>
            log.EntityName == nameof(MaterialRecipe) ||
            log.EntityName == nameof(MaterialRecipeLine)));
    }

    [TestMethod]
    public async Task SavingRecipeRejectsUsingOutputItemAsItsOwnComponent()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateSchemaAsync(db);
        db.Items.Add(new Item { Id = 1, Code = "MAMUL-1", Name = "Mamül 1", Category = "Mamül", Unit = "Adet", IsActive = true });
        await db.SaveChangesAsync();

        var controller = new MaterialRecipesController(db);
        var result = await controller.SaveByItem(
            1,
            new SaveMaterialRecipeRequest(
                "Kendi kendini içeren reçete",
                1,
                true,
                [new SaveMaterialRecipeLineRequest(1, 1, "Adet")]),
            CancellationToken.None);

        Assert.IsInstanceOfType(result.Result, typeof(BadRequestObjectResult));
        Assert.AreEqual(0, await db.MaterialRecipes.CountAsync());
        Assert.AreEqual(0, await db.MaterialRecipeLines.CountAsync());
    }

    [TestMethod]
    public async Task DeactivatingOutputItemDisablesRecipeAndPreservesItsLines()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        await using var db = new AppDbContext(options);
        await CreateSchemaAsync(db);
        db.Items.AddRange(
            new Item { Id = 1, Code = "MAMUL-1", Name = "Mamül 1", Category = "Mamül", Unit = "Adet", IsActive = false },
            new Item { Id = 2, Code = "YARI-1", Name = "Yarı Mamül 1", Category = "Yarı Mamül", Unit = "Adet", IsActive = false });
        db.MaterialRecipes.Add(new MaterialRecipe { Id = 1, OutputItemId = 1, Name = "Mamül reçetesi", OutputQuantity = 1, IsActive = true });
        db.MaterialRecipeLines.Add(new MaterialRecipeLine { Id = 1, RecipeId = 1, ComponentItemId = 2, Quantity = 2, Unit = "Adet", SortOrder = 0 });
        await db.SaveChangesAsync();

        var controller = new MaterialRecipesController(db);
        var deactivated = await controller.SaveByItem(
            1,
            new SaveMaterialRecipeRequest("Mamül reçetesi", 1, false, [new SaveMaterialRecipeLineRequest(2, 2, "Adet")]),
            CancellationToken.None);

        Assert.IsInstanceOfType(deactivated.Result, typeof(OkObjectResult));
        Assert.IsFalse((await db.MaterialRecipes.SingleAsync()).IsActive);
        Assert.AreEqual(1, await db.MaterialRecipeLines.CountAsync());

        var reactivated = await controller.SaveByItem(
            1,
            new SaveMaterialRecipeRequest("Mamül reçetesi", 1, true, []),
            CancellationToken.None);

        Assert.IsInstanceOfType(reactivated.Result, typeof(BadRequestObjectResult));
        Assert.IsFalse((await db.MaterialRecipes.SingleAsync()).IsActive);
    }

    private static Task<int> CreateSchemaAsync(AppDbContext db) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE Items (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                Unit TEXT NOT NULL,
                Category TEXT NOT NULL,
                MaterialCategoryId INTEGER NULL,
                MaterialScopeId INTEGER NULL,
                MaterialGroupId INTEGER NULL,
                MaterialSubgroupId INTEGER NULL,
                MaterialSpecialCodeId INTEGER NULL,
                ManufacturerCode TEXT NULL,
                SpecialCode1 TEXT NULL,
                SpecialCode2 TEXT NULL,
                SpecialCode3 TEXT NULL,
                SpecialCode4 TEXT NULL,
                SpecialCode5 TEXT NULL,
                SpecialCode6 TEXT NULL,
                SpecialCode7 TEXT NULL,
                SpecialCode8 TEXT NULL,
                SpecialCode9 TEXT NULL,
                SpecialCode10 TEXT NULL,
                SpecialCode11 TEXT NULL,
                SpecialCode12 TEXT NULL,
                MinimumStockLevel TEXT NOT NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL,
                SourceType INTEGER NOT NULL,
                ExternalReferenceId TEXT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE MaterialRecipes (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                OutputItemId INTEGER NOT NULL,
                Name TEXT NULL,
                OutputQuantity TEXT NOT NULL,
                IsActive INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL,
                CONSTRAINT FK_MaterialRecipes_Items_OutputItemId FOREIGN KEY (OutputItemId) REFERENCES Items(Id) ON DELETE RESTRICT
            );
            CREATE UNIQUE INDEX IX_MaterialRecipes_OutputItemId ON MaterialRecipes(OutputItemId);
            CREATE TABLE MaterialRecipeLines (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                RecipeId INTEGER NOT NULL,
                ComponentItemId INTEGER NOT NULL,
                Quantity TEXT NOT NULL,
                Unit TEXT NOT NULL,
                SortOrder INTEGER NOT NULL,
                CONSTRAINT FK_MaterialRecipeLines_MaterialRecipes_RecipeId FOREIGN KEY (RecipeId) REFERENCES MaterialRecipes(Id) ON DELETE CASCADE,
                CONSTRAINT FK_MaterialRecipeLines_Items_ComponentItemId FOREIGN KEY (ComponentItemId) REFERENCES Items(Id) ON DELETE RESTRICT
            );
            CREATE TABLE AuditLogs (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                EntityName TEXT NOT NULL,
                EntityId TEXT NOT NULL,
                Action TEXT NOT NULL,
                ChangedAtUtc TEXT NOT NULL,
                ChangedByUserId INTEGER NULL,
                ChangedByUserName TEXT NOT NULL,
                ChangedFieldsJson TEXT NOT NULL,
                OldValuesJson TEXT NULL,
                NewValuesJson TEXT NULL
            );
            """);
}

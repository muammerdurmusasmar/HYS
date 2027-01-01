using HYS.Controllers;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class MaterialCatalogControllerTests
{
    [TestMethod]
    public async Task MaterialVatDefinitionsUseStandardFieldsAndUniqueCodes()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var controller = new MaterialVatDefinitionsController(db);

        var created = await controller.Create(
            new SaveMaterialVatDefinitionRequest(" 20 ", " KDV %20 ", true),
            CancellationToken.None);
        var duplicate = await controller.Create(
            new SaveMaterialVatDefinitionRequest("20", "Yinelenen", true),
            CancellationToken.None);

        Assert.IsInstanceOfType(created.Result, typeof(CreatedAtActionResult));
        Assert.IsInstanceOfType(duplicate.Result, typeof(ConflictObjectResult));
        var definition = await db.MaterialVatDefinitions.SingleAsync();
        Assert.AreEqual("20", definition.Code);
        Assert.AreEqual("KDV %20", definition.Name);

        var updated = await controller.Update(
            definition.Id,
            new SaveMaterialVatDefinitionRequest("10", "KDV %10", false),
            CancellationToken.None);
        Assert.IsInstanceOfType(updated.Result, typeof(OkObjectResult));
        Assert.AreEqual("10", definition.Code);
        Assert.IsFalse(definition.IsActive);
    }

    [TestMethod]
    public async Task SpecialCodesAreUniqueWithinTheirGroupAndCanBeUpdated()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var controller = new MaterialSpecialCodesController(db);

        var created = await controller.Create(
            new SaveMaterialSpecialCodeRequest(" QUALITY ", " A ", " Premium ", true),
            CancellationToken.None);
        Assert.IsInstanceOfType(created.Result, typeof(CreatedAtActionResult));
        var value = (MaterialSpecialCode)((CreatedAtActionResult)created.Result!).Value!;
        Assert.AreEqual("QUALITY", value.GroupCode);
        Assert.AreEqual("A", value.Code);
        Assert.AreEqual("Premium", value.Name);

        var duplicate = await controller.Create(
            new SaveMaterialSpecialCodeRequest("QUALITY", "A", "Duplicate", true),
            CancellationToken.None);
        var otherGroup = await controller.Create(
            new SaveMaterialSpecialCodeRequest("COLOR", "A", "Amber", true),
            CancellationToken.None);
        Assert.IsInstanceOfType(duplicate.Result, typeof(ConflictObjectResult));
        Assert.IsInstanceOfType(otherGroup.Result, typeof(CreatedAtActionResult));

        var updated = await controller.Update(
            value.Id,
            new SaveMaterialSpecialCodeRequest("QUALITY", "A", "Standard", false),
            CancellationToken.None);
        Assert.IsInstanceOfType(updated.Result, typeof(OkObjectResult));
        var persisted = await db.MaterialSpecialCodes.SingleAsync(item => item.Id == value.Id);
        Assert.AreEqual("Standard", persisted.Name);
        Assert.IsFalse(persisted.IsActive);
    }

    [TestMethod]
    public async Task MaterialUnitsValidateDecimalPlacesAndUniqueCodes()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var controller = new MaterialUnitsController(db);

        var invalid = await controller.Create(
            new SaveMaterialUnitRequest("KG", "Kilogram", "kg", 7, true),
            CancellationToken.None);
        var created = await controller.Create(
            new SaveMaterialUnitRequest(" KG ", " Kilogram ", " kg ", 3, true),
            CancellationToken.None);
        var duplicate = await controller.Create(
            new SaveMaterialUnitRequest("KG", "Another name", null, 0, true),
            CancellationToken.None);

        Assert.IsInstanceOfType(invalid.Result, typeof(BadRequestObjectResult));
        Assert.IsInstanceOfType(created.Result, typeof(CreatedAtActionResult));
        Assert.IsInstanceOfType(duplicate.Result, typeof(ConflictObjectResult));
        var unit = await db.MaterialUnits.SingleAsync();
        Assert.AreEqual("KG", unit.Code);
        Assert.AreEqual("kg", unit.Symbol);
        Assert.AreEqual(3, unit.DecimalPlaces);
    }

    [TestMethod]
    public async Task UnitPricesRequireKnownReferencesAndAreUniquePerItemUnitCurrency()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var item = new Item { Code = "MAT-1", Name = "Hammadde", Unit = "Kilogram", Category = "Hammadde" };
        var unit = new MaterialUnit { Code = "KG", Name = "Kilogram", IsActive = true };
        var currency = new FinanceDefinition
        {
            Kind = FinanceDefinitionKinds.Currency,
            Code = "TRY",
            Name = "Türk Lirası",
            IsActive = true,
        };
        db.AddRange(item, unit, currency);
        await db.SaveChangesAsync();

        var controller = new MaterialUnitPricesController(db);
        var request = new SaveMaterialUnitPriceRequest(item.Id, unit.Id, " try ", 25.75m, true);
        var created = await controller.Create(request, CancellationToken.None);
        Assert.IsInstanceOfType(created.Result, typeof(CreatedAtActionResult));
        var value = (MaterialUnitPriceDto)((CreatedAtActionResult)created.Result!).Value!;
        Assert.AreEqual("TRY", value.CurrencyCode);
        Assert.AreEqual("MAT-1", value.ItemCode);
        Assert.AreEqual("KG", value.UnitCode);

        var duplicate = await controller.Create(request, CancellationToken.None);
        var negative = await controller.Create(
            request with { CurrencyCode = "TRY", UnitPrice = -1 },
            CancellationToken.None);
        Assert.IsInstanceOfType(duplicate.Result, typeof(ConflictObjectResult));
        Assert.IsInstanceOfType(negative.Result, typeof(BadRequestObjectResult));
    }

    private static async Task<SqliteConnection> CreateDatabaseAsync()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var db = CreateContext(connection);
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE MaterialSpecialCodes (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                GroupCode TEXT NOT NULL,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IX_MaterialSpecialCodes_GroupCode_Code ON MaterialSpecialCodes (GroupCode, Code);
            CREATE TABLE MaterialUnits (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                Symbol TEXT NULL,
                DecimalPlaces INTEGER NOT NULL,
                IsActive INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IX_MaterialUnits_Code ON MaterialUnits (Code);
            CREATE TABLE MaterialVatDefinitions (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IX_MaterialVatDefinitions_Code ON MaterialVatDefinitions (Code);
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
            CREATE TABLE FinanceDefinitions (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Kind TEXT NOT NULL,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                CurrencyCode TEXT NULL,
                WarehouseId INTEGER NULL,
                ResponsiblePersonnelId INTEGER NULL,
                Income TEXT NULL,
                Expense TEXT NULL,
                Balance TEXT NULL,
                InventoryDirection INTEGER NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL
            );
            CREATE TABLE MaterialUnitPrices (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                ItemId INTEGER NOT NULL,
                MaterialUnitId INTEGER NOT NULL,
                CurrencyCode TEXT NOT NULL,
                UnitPrice TEXT NOT NULL,
                IsActive INTEGER NOT NULL,
                FOREIGN KEY (ItemId) REFERENCES Items (Id) ON DELETE RESTRICT,
                FOREIGN KEY (MaterialUnitId) REFERENCES MaterialUnits (Id) ON DELETE RESTRICT
            );
            CREATE UNIQUE INDEX IX_MaterialUnitPrices_ItemId_MaterialUnitId_CurrencyCode ON MaterialUnitPrices (ItemId, MaterialUnitId, CurrencyCode);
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
        return connection;
    }

    private static AppDbContext CreateContext(SqliteConnection connection) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);
}

using HYS.Controllers;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class ItemMaterialClassificationTests
{
    [TestMethod]
    public async Task MaterialCategoryDefinitionsRejectDuplicateCodes()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var controller = new MaterialCategoriesController(db);
        var request = new SaveMaterialCategoryRequest("HARDWARE", "Donanım", true);

        var created = await controller.Create(request, CancellationToken.None);
        var duplicate = await controller.Create(request, CancellationToken.None);

        Assert.IsInstanceOfType(created.Result, typeof(CreatedAtActionResult));
        Assert.IsInstanceOfType(duplicate.Result, typeof(ConflictObjectResult));
        Assert.AreEqual(2, await db.MaterialCategories.CountAsync());
    }

    [TestMethod]
    public async Task CreateItemPersistsClassificationDefinitions()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var item = new Item
        {
            Code = "MAT-1",
            Name = "Hammadde",
            MaterialScopeId = 1,
            MaterialGroupId = 10,
            MaterialSubgroupId = 101,
            MaterialSpecialCodeId = 5,
            MaterialCategoryId = 7,
            ManufacturerCode = "MFR-100",
            SpecialCode1 = "SC-1",
            SpecialCode2 = "SC-2",
            SpecialCode3 = "SC-3",
            SpecialCode4 = "SC-4",
            SpecialCode5 = "SC-5",
            SpecialCode6 = "SC-6",
            SpecialCode7 = "SC-7",
            SpecialCode8 = "SC-8",
            SpecialCode9 = "SC-9",
            SpecialCode10 = "SC-10",
            SpecialCode11 = "SC-11",
            SpecialCode12 = "SC-12",
        };

        var result = await new ItemsController(db).CreateItem(item);

        Assert.IsInstanceOfType(result.Result, typeof(CreatedAtActionResult));
        var saved = await db.Items.AsNoTracking().SingleAsync();
        Assert.AreEqual(1, saved.MaterialScopeId);
        Assert.AreEqual(10, saved.MaterialGroupId);
        Assert.AreEqual(101, saved.MaterialSubgroupId);
        Assert.AreEqual(5, saved.MaterialSpecialCodeId);
        Assert.AreEqual(7, saved.MaterialCategoryId);
        Assert.AreEqual("MFR-100", saved.ManufacturerCode);
        Assert.AreEqual("SC-1", saved.SpecialCode1);
        Assert.AreEqual("SC-2", saved.SpecialCode2);
        Assert.AreEqual("SC-3", saved.SpecialCode3);
        Assert.AreEqual("SC-4", saved.SpecialCode4);
        Assert.AreEqual("SC-5", saved.SpecialCode5);
        Assert.AreEqual("SC-6", saved.SpecialCode6);
        Assert.AreEqual("SC-7", saved.SpecialCode7);
        Assert.AreEqual("SC-8", saved.SpecialCode8);
        Assert.AreEqual("SC-9", saved.SpecialCode9);
        Assert.AreEqual("SC-10", saved.SpecialCode10);
        Assert.AreEqual("SC-11", saved.SpecialCode11);
        Assert.AreEqual("SC-12", saved.SpecialCode12);
    }

    [TestMethod]
    public async Task CreateItemRejectsGroupOutsideSelectedScope()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var item = new Item
        {
            Code = "MAT-1",
            Name = "Hammadde",
            MaterialScopeId = 2,
            MaterialGroupId = 10,
        };

        var result = await new ItemsController(db).CreateItem(item);

        Assert.IsInstanceOfType(result.Result, typeof(BadRequestObjectResult));
        Assert.AreEqual(0, await db.Items.CountAsync());
    }

    [TestMethod]
    public async Task UpdateItemPersistsManufacturerAndCustomCodes()
    {
        await using var connection = await CreateDatabaseAsync();
        await using var db = CreateContext(connection);
        var controller = new ItemsController(db);
        var created = await controller.CreateItem(new Item { Code = "MAT-1", Name = "Hammadde" });
        var saved = (Item)((CreatedAtActionResult)created.Result!).Value!;
        var updated = new Item
        {
            Code = "MAT-1",
            Name = "Hammadde",
            MaterialCategoryId = 7,
            ManufacturerCode = "MFR-UPDATED",
            SpecialCode1 = "UPDATED-1",
            SpecialCode10 = "UPDATED-10",
            SpecialCode11 = "UPDATED-11",
            SpecialCode12 = "UPDATED-12",
        };

        var result = await controller.UpdateItem(saved.Id, updated);

        Assert.IsInstanceOfType(result, typeof(OkObjectResult));
        var persisted = await db.Items.AsNoTracking().SingleAsync();
        Assert.AreEqual("MFR-UPDATED", persisted.ManufacturerCode);
        Assert.AreEqual(7, persisted.MaterialCategoryId);
        Assert.AreEqual("UPDATED-1", persisted.SpecialCode1);
        Assert.AreEqual("UPDATED-10", persisted.SpecialCode10);
        Assert.AreEqual("UPDATED-11", persisted.SpecialCode11);
        Assert.AreEqual("UPDATED-12", persisted.SpecialCode12);
    }

    private static AppDbContext CreateContext(SqliteConnection connection) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);

    private static async Task<SqliteConnection> CreateDatabaseAsync()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var db = CreateContext(connection);
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE MaterialScopes (Id INTEGER NOT NULL PRIMARY KEY, Code TEXT NOT NULL, Name TEXT NOT NULL, IsActive INTEGER NOT NULL);
            CREATE TABLE MaterialGroups (Id INTEGER NOT NULL PRIMARY KEY, Code TEXT NOT NULL, Name TEXT NOT NULL, IsActive INTEGER NOT NULL, MaterialScopeId INTEGER NOT NULL);
            CREATE TABLE MaterialSubgroups (Id INTEGER NOT NULL PRIMARY KEY, Code TEXT NOT NULL, Name TEXT NOT NULL, IsActive INTEGER NOT NULL, MaterialGroupId INTEGER NOT NULL);
            CREATE TABLE MaterialSpecialCodes (Id INTEGER NOT NULL PRIMARY KEY, GroupCode TEXT NOT NULL, Code TEXT NOT NULL, Name TEXT NOT NULL, IsActive INTEGER NOT NULL);
            CREATE TABLE MaterialCategories (Id INTEGER NOT NULL PRIMARY KEY, Code TEXT NOT NULL, Name TEXT NOT NULL, IsActive INTEGER NOT NULL);
            CREATE TABLE Items (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                Unit TEXT NOT NULL,
                Category TEXT NOT NULL,
                MaterialScopeId INTEGER NULL,
                MaterialGroupId INTEGER NULL,
                MaterialSubgroupId INTEGER NULL,
                MaterialSpecialCodeId INTEGER NULL,
                MaterialCategoryId INTEGER NULL,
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
                MinimumStockLevel NUMERIC NOT NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL,
                SourceType INTEGER NOT NULL,
                ExternalReferenceId TEXT NULL,
                CreatedAt TEXT NOT NULL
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
            INSERT INTO MaterialScopes (Id, Code, Name, IsActive) VALUES (1, 'OPS', 'Operasyon', 1), (2, 'FIN', 'Finans', 1);
            INSERT INTO MaterialGroups (Id, Code, Name, IsActive, MaterialScopeId) VALUES (10, 'RAW', 'Hammadde', 1, 1), (20, 'FIN', 'Finans Grubu', 1, 2);
            INSERT INTO MaterialSubgroups (Id, Code, Name, IsActive, MaterialGroupId) VALUES (101, 'METAL', 'Metal', 1, 10);
            INSERT INTO MaterialSpecialCodes (Id, GroupCode, Code, Name, IsActive) VALUES (5, 'GENEL', '01', 'Genel', 1);
            INSERT INTO MaterialCategories (Id, Code, Name, IsActive) VALUES (7, 'ELEKTRIK', 'Elektrik', 1);
            """);
        return connection;
    }
}

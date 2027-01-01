using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class WorkOrderMaterialIssueServiceTests
{
    [TestMethod]
    public async Task SynchronizeCreatesStockOutAndDeactivationRestoresAvailableBalance()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await CreateSchemaAsync(db);
        var status = new WorkOrderDefinition { Id = 1, Kind = "status", Code = "OPEN", Name = "Açık" };
        var warehouse = new Warehouse { Id = 1, Code = "D1", Name = "Ana Depo", IsActive = true };
        var item = new Item { Id = 1, Code = "M1", Name = "Malzeme", Unit = "Adet", Category = "Genel", IsActive = true };
        db.AddRange(status, warehouse, item);
        db.WorkOrders.Add(new WorkOrder
        {
            Id = 1,
            Title = "Bakım",
            StatusId = status.Id,
            MaterialIssueTiming = WorkOrderMaterialIssueTiming.OnSave,
        });
        db.ItemMovements.Add(new ItemMovement
        {
            DocumentNo = "IN-1",
            MovementType = ItemMovementType.In,
            WarehouseId = warehouse.Id,
            ItemId = item.Id,
            Quantity = 10,
            IsActive = true,
        });
        await db.SaveChangesAsync();

        var line = new WorkOrderMaterialLine
        {
            WorkOrderId = 1,
            ItemId = item.Id,
            WarehouseId = warehouse.Id,
            Quantity = 3,
            UnitPrice = 2,
        };
        db.WorkOrderMaterialLines.Add(line);
        await db.SaveChangesAsync();
        var order = await db.WorkOrders.Include(item => item.Status).SingleAsync();
        var service = new WorkOrderMaterialIssueService(db);

        var error = await service.SynchronizeAsync(order, CancellationToken.None);

        Assert.IsNull(error);
        Assert.AreEqual(1, await db.ItemMovements.CountAsync(movement => movement.MovementType == ItemMovementType.Out));
        Assert.AreEqual(7, await db.ItemMovements
            .Where(movement => movement.WarehouseId == warehouse.Id && movement.ItemId == item.Id)
            .SumAsync(movement => movement.MovementType == ItemMovementType.In ? movement.Quantity : -movement.Quantity));
        var persistedLine = await db.WorkOrderMaterialLines.Include(item => item.ItemMovement).SingleAsync();
        WorkOrderMaterialIssueService.Deactivate(persistedLine);
        await db.SaveChangesAsync();

        Assert.AreEqual(0, await db.ItemMovements.CountAsync(movement => movement.MovementType == ItemMovementType.Out));
        Assert.IsFalse(await db.ItemMovements.IgnoreQueryFilters().AnyAsync(movement => movement.MovementType == ItemMovementType.Out && movement.IsActive));
        Assert.AreEqual(2, await db.ItemMovements.IgnoreQueryFilters().CountAsync());
    }

    [TestMethod]
    public async Task SynchronizeRejectsInsufficientStockWithoutCreatingMovement()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await CreateSchemaAsync(db);
        var status = new WorkOrderDefinition { Id = 1, Kind = "status", Code = "OPEN", Name = "Açık" };
        var warehouse = new Warehouse { Id = 1, Code = "D1", Name = "Ana Depo", IsActive = true };
        var item = new Item { Id = 1, Code = "M1", Name = "Malzeme", Unit = "Adet", Category = "Genel", IsActive = true };
        db.AddRange(status, warehouse, item);
        db.WorkOrders.Add(new WorkOrder { Id = 1, Title = "Bakım", StatusId = status.Id });
        db.ItemMovements.Add(new ItemMovement
        {
            DocumentNo = "IN-1",
            MovementType = ItemMovementType.In,
            WarehouseId = warehouse.Id,
            ItemId = item.Id,
            Quantity = 2,
        });
        await db.SaveChangesAsync();
        db.WorkOrderMaterialLines.Add(new WorkOrderMaterialLine
        {
            WorkOrderId = 1,
            ItemId = item.Id,
            WarehouseId = warehouse.Id,
            Quantity = 3,
        });
        await db.SaveChangesAsync();

        var order = await db.WorkOrders.Include(item => item.Status).SingleAsync();
        var error = await new WorkOrderMaterialIssueService(db).SynchronizeAsync(order, CancellationToken.None);

        Assert.IsNotNull(error);
        Assert.AreEqual(0, await db.ItemMovements.CountAsync(movement => movement.MovementType == ItemMovementType.Out));
        Assert.AreEqual(1, await db.ItemMovements.CountAsync());
    }

    [TestMethod]
    public async Task OnClosePolicyWaitsForConfiguredClosedStatus()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await CreateSchemaAsync(db);
        var status = new WorkOrderDefinition { Id = 1, Kind = "status", Code = "OPEN", Name = "Açık" };
        var warehouse = new Warehouse { Id = 1, Code = "D1", Name = "Ana Depo", IsActive = true };
        var item = new Item { Id = 1, Code = "M1", Name = "Malzeme", Unit = "Adet", Category = "Genel", IsActive = true };
        db.AddRange(status, warehouse, item);
        db.WorkOrders.Add(new WorkOrder
        {
            Id = 1,
            Title = "Bakım",
            StatusId = status.Id,
            MaterialIssueTiming = WorkOrderMaterialIssueTiming.OnClose,
        });
        db.ItemMovements.Add(new ItemMovement
        {
            DocumentNo = "IN-1",
            MovementType = ItemMovementType.In,
            WarehouseId = warehouse.Id,
            ItemId = item.Id,
            Quantity = 10,
        });
        await db.SaveChangesAsync();
        db.WorkOrderMaterialLines.Add(new WorkOrderMaterialLine
        {
            WorkOrderId = 1,
            ItemId = item.Id,
            WarehouseId = warehouse.Id,
            Quantity = 3,
        });
        await db.SaveChangesAsync();

        var order = await db.WorkOrders.Include(item => item.Status).SingleAsync();
        var service = new WorkOrderMaterialIssueService(db);
        var beforeClosingError = await service.SynchronizeAsync(order, CancellationToken.None);

        Assert.IsNull(beforeClosingError);
        Assert.AreEqual(0, await db.ItemMovements.CountAsync(movement => movement.MovementType == ItemMovementType.Out));

        order.Status.IsClosed = true;
        await db.SaveChangesAsync();
        var afterClosingError = await service.SynchronizeAsync(order, CancellationToken.None);

        Assert.IsNull(afterClosingError);
        Assert.AreEqual(1, await db.ItemMovements.CountAsync(movement => movement.MovementType == ItemMovementType.Out));
    }

    private static Task<int> CreateSchemaAsync(AppDbContext db) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE WorkOrderDefinitions (
                Id INTEGER NOT NULL PRIMARY KEY,
                Kind TEXT NOT NULL,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL DEFAULT 0,
                IsClosed INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL
            );
            CREATE TABLE WorkOrders (
                Id INTEGER NOT NULL PRIMARY KEY,
                Title TEXT NOT NULL,
                Description TEXT NULL,
                AssetId INTEGER NULL,
                StatusId INTEGER NOT NULL,
                PriorityId INTEGER NULL,
                TypeId INTEGER NULL,
                WorkTypeId INTEGER NULL,
                WaitingReasonId INTEGER NULL,
                MaterialIssueTiming INTEGER NOT NULL,
                RequestedAtUtc TEXT NOT NULL,
                PlannedStartAtUtc TEXT NULL,
                PlannedEndAtUtc TEXT NULL,
                CreatedAtUtc TEXT NOT NULL,
                UpdatedAtUtc TEXT NOT NULL
            );
            CREATE TABLE Items (
                Id INTEGER NOT NULL PRIMARY KEY,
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
                MinimumStockLevel NUMERIC NOT NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL DEFAULT 0,
                SourceType INTEGER NOT NULL,
                ExternalReferenceId TEXT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE Warehouses (
                Id INTEGER NOT NULL PRIMARY KEY,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                Location TEXT NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL DEFAULT 0,
                SourceType INTEGER NOT NULL,
                ExternalReferenceId TEXT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE StockMovements (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                DocumentNo TEXT NOT NULL,
                MovementDate TEXT NOT NULL,
                MovementType INTEGER NOT NULL,
                WarehouseId INTEGER NOT NULL,
                ItemId INTEGER NOT NULL,
                Quantity NUMERIC NOT NULL,
                UnitPrice NUMERIC NOT NULL,
                Description TEXT NULL,
                SourceType INTEGER NOT NULL,
                ExternalReferenceId TEXT NULL,
                CreatedAt TEXT NOT NULL,
                IsActive INTEGER NOT NULL
            );
            CREATE TABLE WorkOrderMaterialLines (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                WorkOrderId INTEGER NOT NULL,
                ItemId INTEGER NOT NULL,
                WarehouseId INTEGER NOT NULL,
                Quantity NUMERIC NOT NULL,
                UnitPrice NUMERIC NOT NULL,
                Description TEXT NULL,
                ItemMovementId INTEGER NULL,
                IsActive INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL,
                UpdatedAtUtc TEXT NOT NULL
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

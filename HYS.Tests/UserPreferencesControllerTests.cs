using HYS.Controllers;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class UserPreferencesControllerTests
{
    [TestMethod]
    public async Task PageIconSizesDefaultToOneByOneCentimeter()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await CreateUserPreferencesSchemaAsync(db);
        var controller = new UserPreferencesController(db);

        var result = await controller.GetPageIconSizes(CancellationToken.None);
        var sizes = (IReadOnlyDictionary<string, PageIconSizeDto>)((OkObjectResult)result.Result!).Value!;

        Assert.AreEqual(5, sizes.Count);
        Assert.IsTrue(sizes.Values.All(size => size.WidthCm == 1m && size.HeightCm == 1m));
    }

    [TestMethod]
    public async Task PageIconSizesSaveSystemWideAndRejectOutOfRangeValues()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await CreateUserPreferencesSchemaAsync(db);
        var controller = new UserPreferencesController(db);
        var sizes = new Dictionary<string, PageIconSizeDto>
        {
            ["currents"] = new(2, 1),
            ["items"] = new(1, 1),
            ["fixed-assets"] = new(1, 1),
            ["personnel"] = new(1, 1),
            ["warehouses"] = new(1, 1),
        };

        var saved = await controller.SetPageIconSizes(sizes, CancellationToken.None);
        Assert.IsInstanceOfType(saved.Result, typeof(OkObjectResult));
        var preference = await db.UserPreferences.SingleAsync();
        Assert.IsNull(preference.UserId);
        Assert.AreEqual("PAGE_ICON_SIZES", preference.PreferenceKey);

        var invalid = await controller.SetPageIconSizes(
            sizes.ToDictionary(pair => pair.Key, pair => pair.Key == "currents" ? pair.Value with { WidthCm = 5.1m } : pair.Value),
            CancellationToken.None);

        Assert.IsInstanceOfType(invalid.Result, typeof(BadRequestObjectResult));
        Assert.AreEqual(2m, ((IReadOnlyDictionary<string, PageIconSizeDto>)((OkObjectResult)saved.Result!).Value!)["currents"].WidthCm);
        Assert.AreEqual(1, await db.UserPreferences.CountAsync());
    }

    private static Task CreateUserPreferencesSchemaAsync(AppDbContext db) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE UserPreferences (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                PreferenceKey TEXT NOT NULL,
                PreferenceValue TEXT NOT NULL,
                UserId INTEGER NULL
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

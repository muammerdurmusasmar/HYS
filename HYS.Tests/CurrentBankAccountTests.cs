using HYS.Controllers;
using HYS.Data;
using HYS.Models;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class CurrentBankAccountTests
{
    [TestMethod]
    public void CurrentAccountValidationAttributesBelongToRecordParameters()
    {
        var codeParameter = typeof(SaveCurrentAccountRequest)
            .GetConstructors()
            .Single()
            .GetParameters()
            .Single(parameter => parameter.Name == nameof(SaveCurrentAccountRequest.Code));

        Assert.IsTrue(codeParameter.IsDefined(typeof(RequiredAttribute), inherit: false));
        Assert.IsTrue(codeParameter.IsDefined(typeof(MaxLengthAttribute), inherit: false));
        Assert.IsFalse(typeof(SaveCurrentAccountRequest)
            .GetProperty(nameof(SaveCurrentAccountRequest.Code))!
            .IsDefined(typeof(RequiredAttribute), inherit: false));
        Assert.IsNull(typeof(SaveCurrentAccountRequest).GetProperty("Section"));
    }

    [TestMethod]
    public async Task CurrentBankAccountsCanBeSavedUpdatedAndHaveOneDefault()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE CurrentDefinitions (
                Id INTEGER NOT NULL PRIMARY KEY,
                Kind TEXT NOT NULL,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL
            );
            CREATE TABLE CurrentAccounts (
                ID INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                KODU TEXT NOT NULL,
                TANIMI TEXT NOT NULL,
                TIP INTEGER NULL,
                KATEGORI INTEGER NULL,
                FAALIYETID INTEGER NULL,
                ODEMESEKLIID INTEGER NULL,
                ODEMESEKLI TEXT NULL,
                ODEMEVADESIID INTEGER NULL,
                ODEMEVADESI TEXT NULL,
                VERGINO TEXT NULL,
                VERGIDAIRESI TEXT NULL,
                TELEFON1 TEXT NULL,
                TELEFON2 TEXT NULL,
                FAXNO TEXT NULL,
                MAIL TEXT NULL,
                ADRES TEXT NULL,
                ULKE TEXT NULL,
                ULKEID INTEGER NULL,
                SEHIR TEXT NULL,
                ILCE TEXT NULL,
                ARACI TEXT NULL,
                KISIM TEXT NULL,
                IsActive INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL
            );
            CREATE TABLE FinanceDefinitions (
                Id INTEGER NOT NULL PRIMARY KEY,
                Kind TEXT NOT NULL,
                Code TEXT NOT NULL,
                Name TEXT NOT NULL,
                CurrencyCode TEXT NULL,
                WarehouseId INTEGER NULL,
                ResponsiblePersonnelId INTEGER NULL,
                Income NUMERIC NULL,
                Expense NUMERIC NULL,
                Balance NUMERIC NULL,
                InventoryDirection INTEGER NULL,
                IsActive INTEGER NOT NULL,
                IsDefault INTEGER NOT NULL,
                CreatedAtUtc TEXT NOT NULL
            );
            CREATE TABLE CurrentBankAccounts (
                Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                CurrentId INTEGER NOT NULL,
                BankDefinitionId INTEGER NOT NULL,
                BranchName TEXT NULL,
                AccountNumber TEXT NULL,
                Iban TEXT NULL,
                CurrencyCode TEXT NULL,
                IsDefault INTEGER NOT NULL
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
        db.FinanceDefinitions.AddRange(
            new FinanceDefinition { Id = 1, Kind = FinanceDefinitionKinds.Bank, Code = "B01", Name = "Banka 1", IsActive = true },
            new FinanceDefinition { Id = 2, Kind = FinanceDefinitionKinds.Bank, Code = "B02", Name = "Banka 2", IsActive = true },
            new FinanceDefinition { Id = 3, Kind = FinanceDefinitionKinds.Country, Code = "TR", Name = "Türkiye", IsActive = true });
        await db.SaveChangesAsync();

        var currentDefinitionsController = new CurrentDefinitionsController(db);
        Assert.IsInstanceOfType(
            (await currentDefinitionsController.Create(
                new SaveCurrentDefinitionRequest("city", "C01", "Ankara", true),
                CancellationToken.None)).Result,
            typeof(CreatedAtActionResult));
        Assert.IsInstanceOfType(
            (await currentDefinitionsController.Create(
                new SaveCurrentDefinitionRequest("district", "D01", "Çankaya", true),
                CancellationToken.None)).Result,
            typeof(CreatedAtActionResult));

        var controller = new CurrentsController(db);
        var createdResult = await controller.Create(
            CreateRequest([
                new SaveCurrentBankAccountRequest(null, 1, "Merkez", "HESAP-1", "TR000000000000000000000000", "TRY", true),
            ], countryId: 3, city: "Ankara", district: "Çankaya"),
            CancellationToken.None);

        Assert.IsInstanceOfType(createdResult.Result, typeof(CreatedAtActionResult));
        var created = (CurrentAccountDto)((CreatedAtActionResult)createdResult.Result!).Value!;
        Assert.AreEqual("Türkiye", created.Country);
        Assert.AreEqual("Ankara", created.City);
        Assert.AreEqual("Çankaya", created.District);
        Assert.IsNull(typeof(CurrentAccountDto).GetProperty("Section"));

        var invalidLocationUpdate = await controller.Update(
            created.Id,
            CreateRequest([], countryId: 3, city: "Tanımsız şehir", district: "Çankaya"),
            CancellationToken.None);
        Assert.IsInstanceOfType(invalidLocationUpdate.Result, typeof(BadRequestObjectResult));

        var firstAccount = created.BankAccounts!.Single();
        var updateResult = await controller.Update(
            created.Id,
            CreateRequest([
                new SaveCurrentBankAccountRequest(firstAccount.Id, 1, "Merkez", "HESAP-1", firstAccount.Iban, "TRY", false),
                new SaveCurrentBankAccountRequest(null, 2, "Şube", "HESAP-2", null, "USD", true),
            ]),
            CancellationToken.None);

        Assert.IsInstanceOfType(updateResult.Result, typeof(OkObjectResult));
        var updated = (CurrentAccountDto)((OkObjectResult)updateResult.Result!).Value!;
        Assert.AreEqual(2, updated.BankAccounts!.Count);
        Assert.AreEqual("Banka 2", updated.BankAccounts.Single(account => account.IsDefault).BankName);

        var invalidUpdate = await controller.Update(
            created.Id,
            CreateRequest(updated.BankAccounts.Select(account =>
                new SaveCurrentBankAccountRequest(
                    account.Id,
                    account.BankDefinitionId,
                    account.BranchName,
                    account.AccountNumber,
                    account.Iban,
                    account.CurrencyCode,
                    true)).ToArray()),
            CancellationToken.None);

        Assert.IsInstanceOfType(invalidUpdate.Result, typeof(BadRequestObjectResult));
        Assert.AreEqual(1, await db.CurrentBankAccounts.CountAsync(account => account.IsDefault));
    }

    private static SaveCurrentAccountRequest CreateRequest(
        IReadOnlyCollection<SaveCurrentBankAccountRequest> bankAccounts,
        int? countryId = null,
        string? city = null,
        string? district = null) =>
        new(
            Code: "CUR-001",
            Name: "Örnek Cari",
            TypeId: null,
            CategoryId: null,
            PaymentMethodId: null,
            PaymentTermId: null,
            TaxNumber: null,
            TaxOffice: null,
            Phone1: null,
            Phone2: null,
            FaxNumber: null,
            Email: null,
            Address: null,
            Country: countryId is null ? null : "Eski ülke adı",
            CountryId: countryId,
            City: city,
            District: district,
            ResponsibleName: null,
            IsActive: true,
            BankAccounts: bankAccounts);
}

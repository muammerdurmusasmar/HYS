using HYS.Data;
using HYS.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class CurrentAccountMappingTests
{
    [TestMethod]
    public void CurrentAccountPropertiesUseTheRequestedLegacyColumnNames()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite("Data Source=:memory:")
            .Options;
        using var db = new AppDbContext(options);
        var entity = db.Model.FindEntityType(typeof(CurrentAccount));
        Assert.IsNotNull(entity);
        var table = StoreObjectIdentifier.Table(entity.GetTableName()!, entity.GetSchema());
        var mappings = new[]
        {
            (Property: nameof(CurrentAccount.Id), Column: "ID"),
            (Property: nameof(CurrentAccount.Code), Column: "KODU"),
            (Property: nameof(CurrentAccount.Name), Column: "TANIMI"),
            (Property: nameof(CurrentAccount.TypeId), Column: "TIP"),
            (Property: nameof(CurrentAccount.ActivityId), Column: "FAALIYETID"),
            (Property: nameof(CurrentAccount.Phone1), Column: "TELEFON1"),
            (Property: nameof(CurrentAccount.Phone2), Column: "TELEFON2"),
            (Property: nameof(CurrentAccount.FaxNumber), Column: "FAXNO"),
            (Property: nameof(CurrentAccount.Email), Column: "MAIL"),
            (Property: nameof(CurrentAccount.District), Column: "ILCE"),
            (Property: nameof(CurrentAccount.City), Column: "SEHIR"),
            (Property: nameof(CurrentAccount.CountryId), Column: "ULKEID"),
            (Property: nameof(CurrentAccount.Country), Column: "ULKE"),
            (Property: nameof(CurrentAccount.PaymentMethodId), Column: "ODEMESEKLIID"),
            (Property: nameof(CurrentAccount.PaymentMethodName), Column: "ODEMESEKLI"),
            (Property: nameof(CurrentAccount.PaymentTermId), Column: "ODEMEVADESIID"),
            (Property: nameof(CurrentAccount.PaymentTermName), Column: "ODEMEVADESI"),
            (Property: nameof(CurrentAccount.ResponsibleName), Column: "ARACI"),
            (Property: nameof(CurrentAccount.TaxNumber), Column: "VERGINO"),
            (Property: nameof(CurrentAccount.TaxOffice), Column: "VERGIDAIRESI"),
            (Property: nameof(CurrentAccount.Address), Column: "ADRES"),
            (Property: nameof(CurrentAccount.CategoryId), Column: "KATEGORI"),
            (Property: nameof(CurrentAccount.Section), Column: "KISIM"),
        };

        foreach (var (propertyName, columnName) in mappings)
        {
            var property = entity.FindProperty(propertyName);
            Assert.IsNotNull(property, $"{propertyName} should exist on CurrentAccount.");
            Assert.AreEqual(columnName, property.GetColumnName(table), $"{propertyName} column mapping.");
        }
    }

    [TestMethod]
    public void CurrentBankAccountsAllowAtMostOneDefaultPerCurrent()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite("Data Source=:memory:")
            .Options;
        using var db = new AppDbContext(options);
        var entity = db.Model.FindEntityType(typeof(CurrentBankAccount));
        Assert.IsNotNull(entity);
        var defaultIndex = entity.GetIndexes().Single(index =>
            index.IsUnique &&
            index.Properties.Select(property => property.Name).SequenceEqual([nameof(CurrentBankAccount.CurrentId)]));

        Assert.AreEqual("[IsDefault] = 1", defaultIndex.GetFilter());
    }

    [TestMethod]
    public void FixedAssetPropertiesUseTheRequestedLegacyColumnNames()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite("Data Source=:memory:")
            .Options;
        using var db = new AppDbContext(options);
        var entity = db.Model.FindEntityType(typeof(FixedAsset));
        Assert.IsNotNull(entity);
        var table = StoreObjectIdentifier.Table(entity.GetTableName()!, entity.GetSchema());
        var mappings = new[]
        {
            (Property: nameof(FixedAsset.Id), Column: "ID"),
            (Property: nameof(FixedAsset.Code), Column: "KODU"),
            (Property: nameof(FixedAsset.Name), Column: "TANIMI"),
            (Property: nameof(FixedAsset.DoorNumber), Column: "KAPINO"),
            (Property: nameof(FixedAsset.OwnerName), Column: "SAHIP"),
            (Property: nameof(FixedAsset.CurrentId), Column: "SAHIPID"),
            (Property: nameof(FixedAsset.ChassisNumber), Column: "SASENO"),
            (Property: nameof(FixedAsset.EngineNumber), Column: "MOTORNO"),
            (Property: nameof(FixedAsset.TypeDefinitionId), Column: "KATEGORIID"),
            (Property: nameof(FixedAsset.Category), Column: "KATEGORI"),
            (Property: nameof(FixedAsset.BrandId), Column: "MARKAID"),
            (Property: nameof(FixedAsset.Brand), Column: "MARKA"),
            (Property: nameof(FixedAsset.ModelId), Column: "MODELID"),
            (Property: nameof(FixedAsset.Model), Column: "MODEL"),
            (Property: nameof(FixedAsset.ColorId), Column: "RENKID"),
            (Property: nameof(FixedAsset.Color), Column: "RENK"),
            (Property: nameof(FixedAsset.ResponsibleName), Column: "SORUMLU"),
            (Property: nameof(FixedAsset.ResponsiblePhone), Column: "TELEFON"),
        };

        foreach (var (propertyName, columnName) in mappings)
        {
            var property = entity.FindProperty(propertyName);
            Assert.IsNotNull(property, $"{propertyName} should exist on FixedAsset.");
            Assert.AreEqual(columnName, property.GetColumnName(table), $"{propertyName} column mapping.");
        }
    }
}

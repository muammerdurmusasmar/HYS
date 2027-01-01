using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/fixedassets")]
public sealed class FixedAssetsController : ControllerBase
{
    private readonly AppDbContext _db;

    public FixedAssetsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var assets = await _db.FixedAssets
            .Include(asset => asset.OwnerCurrent)
            .Include(asset => asset.StatusDefinition)
            .Include(asset => asset.TypeDefinition)
            .Include(asset => asset.GroupDefinition)
            .Include(asset => asset.SectionDefinition)
            .Include(asset => asset.UsagePlaceDefinition)
            .Include(asset => asset.OperationDefinition)
            .Include(asset => asset.ProjectDefinition)
            .OrderBy(asset => asset.Code)
            .ToListAsync(cancellationToken);
        var activeCustodies = await _db.AssetCustodies
            .Where(record => record.ReturnedAt == null)
            .Select(record => new { record.AssetId, record.RecipientName, record.Department, record.AssignedAt })
            .ToListAsync(cancellationToken);
        var custodyByAsset = activeCustodies.ToDictionary(record => record.AssetId);
        var defaultImages = await EntityAttachmentIcons.GetDefaultImagesAsync(
            _db,
            "assets",
            assets.Select(asset => asset.Id).ToArray(),
            cancellationToken);

        return Ok(assets.Select(asset =>
        {
            custodyByAsset.TryGetValue(asset.Id, out var custody);
            return new
            {
                asset.Id,
                asset.Code,
                asset.Name,
                CategoryId = asset.TypeDefinitionId,
                asset.Category,
                asset.StatusDefinitionId,
                StatusCode = asset.StatusDefinition?.Code,
                StatusName = asset.StatusDefinition?.Name,
                asset.TypeDefinitionId,
                TypeCode = asset.TypeDefinition?.Code,
                TypeName = asset.TypeDefinition?.Name,
                asset.GroupDefinitionId,
                GroupCode = asset.GroupDefinition?.Code,
                GroupName = asset.GroupDefinition?.Name,
                asset.SectionDefinitionId,
                SectionCode = asset.SectionDefinition?.Code,
                SectionName = asset.SectionDefinition?.Name,
                asset.UsagePlaceDefinitionId,
                UsagePlaceCode = asset.UsagePlaceDefinition?.Code,
                UsagePlaceName = asset.UsagePlaceDefinition?.Name,
                asset.OperationDefinitionId,
                OperationCode = asset.OperationDefinition?.Code,
                OperationName = asset.OperationDefinition?.Name,
                asset.ProjectDefinitionId,
                ProjectCode = asset.ProjectDefinition?.Code,
                ProjectName = asset.ProjectDefinition?.Name,
                asset.ParentAssetCode,
                asset.Address,
                asset.ExpenseCenter,
                asset.BarcodeCode,
                asset.MaintenanceScore,
                asset.MinuteProductionCost,
                asset.MinuteProductionCurrencyCode,
                asset.MaintenanceCost,
                asset.MaintenanceCurrencyCode,
                asset.DowntimeCost,
                asset.DowntimeCurrencyCode,
                asset.PurchaseCurrencyCode,
                asset.IsLine,
                asset.IsCirculatingAsset,
                asset.IsRentalAsset,
                asset.IsMainAsset,
                asset.Brand,
                asset.BrandId,
                asset.Model,
                asset.ModelId,
                asset.SerialNumber,
                asset.PlateNumber,
                asset.DoorNumber,
                asset.CurrentId,
                OwnerId = asset.CurrentId,
                OwnerName = asset.OwnerCurrent?.Name ?? asset.OwnerName,
                asset.ChassisNumber,
                asset.EngineNumber,
                asset.Color,
                asset.ColorId,
                asset.ResponsibleName,
                asset.ResponsiblePhone,
                asset.RequiresMaintenance,
                asset.PurchaseDate,
                asset.PurchaseCost,
                asset.Description,
                asset.IsActive,
                asset.CreatedAt,
                CurrentRecipientName = custody?.RecipientName,
                CurrentDepartment = custody?.Department,
                CurrentCustodyAssignedAt = custody?.AssignedAt,
                CustodyStatus = custody is null ? "Boşta" : "Zimmetli",
                DefaultImageDataUrl = defaultImages.GetValueOrDefault(asset.Id),
            };
        }));
    }

    [HttpPost]
    public async Task<ActionResult<FixedAsset>> Create([FromBody] FixedAsset asset, CancellationToken cancellationToken)
    {
        var error = await ValidateAssetAsync(asset, null, cancellationToken);
        if (error is not null) return BadRequest(error);

        asset.Code = asset.Code.Trim();
        asset.Name = asset.Name.Trim();
        asset.Category = (await _db.FixedAssetDefinitions
            .Where(definition => definition.Id == asset.TypeDefinitionId)
            .Select(definition => definition.Name)
            .FirstAsync(cancellationToken)).Trim();
        asset.Brand = await ResolveDefinitionNameAsync(asset.BrandId, FixedAssetDefinitionKinds.Brand, asset.Brand, cancellationToken);
        asset.Model = await ResolveDefinitionNameAsync(asset.ModelId, FixedAssetDefinitionKinds.Model, asset.Model, cancellationToken);
        asset.SerialNumber = Clean(asset.SerialNumber);
        CleanAssetDetails(asset);
        asset.Description = Clean(asset.Description);
        asset.CreatedAt = DateTime.UtcNow;
        _db.FixedAssets.Add(asset);
        await _db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = asset.Id }, asset);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] FixedAsset updated, CancellationToken cancellationToken)
    {
        var asset = await _db.FixedAssets.FindAsync([id], cancellationToken);
        if (asset is null) return NotFound("Demirbaş kaydı bulunamadı.");

        var error = await ValidateAssetAsync(updated, id, cancellationToken);
        if (error is not null) return BadRequest(error);

        asset.Code = updated.Code.Trim();
        asset.Name = updated.Name.Trim();
        asset.Category = (await _db.FixedAssetDefinitions
            .Where(definition => definition.Id == updated.TypeDefinitionId)
            .Select(definition => definition.Name)
            .FirstAsync(cancellationToken)).Trim();
        asset.StatusDefinitionId = updated.StatusDefinitionId;
        asset.TypeDefinitionId = updated.TypeDefinitionId;
        asset.GroupDefinitionId = updated.GroupDefinitionId;
        asset.SectionDefinitionId = updated.SectionDefinitionId;
        asset.UsagePlaceDefinitionId = updated.UsagePlaceDefinitionId;
        asset.OperationDefinitionId = updated.OperationDefinitionId;
        asset.ProjectDefinitionId = updated.ProjectDefinitionId;
        asset.ParentAssetCode = Clean(updated.ParentAssetCode);
        asset.Address = Clean(updated.Address);
        asset.ExpenseCenter = Clean(updated.ExpenseCenter);
        asset.BarcodeCode = Clean(updated.BarcodeCode);
        asset.MaintenanceScore = updated.MaintenanceScore;
        asset.MinuteProductionCost = updated.MinuteProductionCost;
        asset.MinuteProductionCurrencyCode = Clean(updated.MinuteProductionCurrencyCode);
        asset.MaintenanceCost = updated.MaintenanceCost;
        asset.MaintenanceCurrencyCode = Clean(updated.MaintenanceCurrencyCode);
        asset.DowntimeCost = updated.DowntimeCost;
        asset.DowntimeCurrencyCode = Clean(updated.DowntimeCurrencyCode);
        asset.PurchaseCurrencyCode = Clean(updated.PurchaseCurrencyCode);
        asset.IsLine = updated.IsLine;
        asset.IsCirculatingAsset = updated.IsCirculatingAsset;
        asset.IsRentalAsset = updated.IsRentalAsset;
        asset.IsMainAsset = updated.IsMainAsset;
        asset.Brand = await ResolveDefinitionNameAsync(updated.BrandId, FixedAssetDefinitionKinds.Brand, updated.Brand, cancellationToken);
        asset.Model = await ResolveDefinitionNameAsync(updated.ModelId, FixedAssetDefinitionKinds.Model, updated.Model, cancellationToken);
        asset.SerialNumber = Clean(updated.SerialNumber);
        asset.CurrentId = updated.CurrentId;
        asset.PlateNumber = Clean(updated.PlateNumber);
        asset.DoorNumber = Clean(updated.DoorNumber);
        asset.OwnerName = Clean(updated.OwnerName);
        asset.ChassisNumber = Clean(updated.ChassisNumber);
        asset.EngineNumber = Clean(updated.EngineNumber);
        asset.Color = Clean(updated.Color);
        asset.BrandId = updated.BrandId;
        asset.ModelId = updated.ModelId;
        asset.ColorId = updated.ColorId;
        asset.ResponsibleName = Clean(updated.ResponsibleName);
        asset.ResponsiblePhone = Clean(updated.ResponsiblePhone);
        asset.RequiresMaintenance = updated.RequiresMaintenance;
        asset.PurchaseDate = updated.PurchaseDate;
        asset.PurchaseCost = updated.PurchaseCost;
        asset.Description = Clean(updated.Description);
        asset.IsActive = updated.IsActive;
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(asset);
    }

    private static void CleanAssetDetails(FixedAsset asset)
    {
        asset.ParentAssetCode = Clean(asset.ParentAssetCode);
        asset.Address = Clean(asset.Address);
        asset.ExpenseCenter = Clean(asset.ExpenseCenter);
        asset.BarcodeCode = Clean(asset.BarcodeCode);
        asset.MinuteProductionCurrencyCode = Clean(asset.MinuteProductionCurrencyCode);
        asset.MaintenanceCurrencyCode = Clean(asset.MaintenanceCurrencyCode);
        asset.DowntimeCurrencyCode = Clean(asset.DowntimeCurrencyCode);
        asset.PurchaseCurrencyCode = Clean(asset.PurchaseCurrencyCode);
        asset.PlateNumber = Clean(asset.PlateNumber);
        asset.DoorNumber = Clean(asset.DoorNumber);
        asset.OwnerName = Clean(asset.OwnerName);
        asset.ChassisNumber = Clean(asset.ChassisNumber);
        asset.EngineNumber = Clean(asset.EngineNumber);
        asset.Color = Clean(asset.Color);
        asset.ResponsibleName = Clean(asset.ResponsibleName);
        asset.ResponsiblePhone = Clean(asset.ResponsiblePhone);
    }

    private async Task<string?> ValidateAssetAsync(FixedAsset asset, int? excludedId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(asset.Code)) return "Demirbaş kodu zorunludur.";
        if (asset.Code.Trim().Length > 40) return "Demirbaş kodu en fazla 40 karakter olabilir.";
        if (string.IsNullOrWhiteSpace(asset.Name)) return "Demirbaş adı zorunludur.";
        if (string.IsNullOrWhiteSpace(asset.Category)) return "Kategori zorunludur.";
        if (asset.PurchaseCost < 0 || asset.MinuteProductionCost < 0 || asset.MaintenanceCost < 0 || asset.DowntimeCost < 0 || asset.MaintenanceScore < 0)
            return "Varlık maliyetleri ve bakım puanı negatif olamaz.";
        if (asset.BrandId is <= 0 || asset.ModelId is <= 0 || asset.ColorId is <= 0)
            return "Marka, model ve renk kimlikleri sıfırdan büyük olmalıdır.";
        if (await _db.FixedAssets.AnyAsync(item => item.Code == asset.Code.Trim() && item.Id != excludedId, cancellationToken))
            return "Bu demirbaş kodu zaten kullanılıyor.";
        var definitions = new[]
        {
            (Id: asset.StatusDefinitionId, Kind: FixedAssetDefinitionKinds.Status, Label: "Varlık durumu"),
            (Id: asset.TypeDefinitionId, Kind: FixedAssetDefinitionKinds.Type, Label: "Varlık türü"),
            (Id: asset.GroupDefinitionId, Kind: FixedAssetDefinitionKinds.Group, Label: "Grup"),
            (Id: asset.SectionDefinitionId, Kind: FixedAssetDefinitionKinds.Section, Label: "Kısım"),
            (Id: asset.UsagePlaceDefinitionId, Kind: FixedAssetDefinitionKinds.UsagePlace, Label: "Sarf yeri"),
            (Id: asset.OperationDefinitionId, Kind: FixedAssetDefinitionKinds.Operation, Label: "İşletme"),
        };
        foreach (var definition in definitions)
        {
            if (definition.Id is null) return $"{definition.Label} seçin.";
            if (!await _db.FixedAssetDefinitions.AnyAsync(
                    item => item.Id == definition.Id && item.Kind == definition.Kind && item.IsActive,
                    cancellationToken))
                return $"Seçilen {definition.Label.ToLowerInvariant()} aktif değil veya bulunamadı.";
        }
        if (asset.ProjectDefinitionId is not null &&
            !await _db.FixedAssetDefinitions.AnyAsync(
                item => item.Id == asset.ProjectDefinitionId &&
                    item.Kind == FixedAssetDefinitionKinds.Project &&
                    item.IsActive,
                cancellationToken))
            return "Seçilen proje aktif değil veya bulunamadı.";
        if (asset.BrandId is not null &&
            !await _db.FixedAssetDefinitions.AnyAsync(
                item => item.Id == asset.BrandId &&
                    item.Kind == FixedAssetDefinitionKinds.Brand &&
                    item.CategoryDefinitionId == asset.TypeDefinitionId &&
                    item.IsActive,
                cancellationToken))
            return "Seçilen marka aktif değil veya varlık kategorisiyle eşleşmiyor.";
        if (asset.ModelId is not null &&
            (asset.BrandId is null ||
             !await _db.FixedAssetDefinitions.AnyAsync(
                 item => item.Id == asset.ModelId &&
                     item.Kind == FixedAssetDefinitionKinds.Model &&
                     item.BrandDefinitionId == asset.BrandId &&
                     item.IsActive,
                 cancellationToken)))
            return "Seçilen model aktif değil veya seçilen markaya bağlı değil.";
        if (asset.CurrentId is not null &&
            !await _db.CurrentAccounts.AnyAsync(
                current => current.Id == asset.CurrentId && current.IsActive,
                cancellationToken) &&
            (excludedId is null ||
             !await _db.FixedAssets.AnyAsync(
                 existing => existing.Id == excludedId && existing.CurrentId == asset.CurrentId,
                 cancellationToken)))
            return "Seçilen cari bulunamadı veya kullanım dışı.";
        return null;
    }

    private async Task<string?> ResolveDefinitionNameAsync(
        int? definitionId,
        string kind,
        string? fallback,
        CancellationToken cancellationToken) =>
        definitionId is null
            ? Clean(fallback)
            : await _db.FixedAssetDefinitions
                .Where(definition => definition.Id == definitionId && definition.Kind == kind)
                .Select(definition => definition.Name)
                .FirstAsync(cancellationToken);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

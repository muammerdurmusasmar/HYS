using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ItemsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ItemsController(AppDbContext context)
        {
            _context = context;
        }

        // 1. Tüm malzemeleri Toplam Stok ve Depo Dağılımı ile listele (GET: api/items)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<object>>> GetItems(CancellationToken cancellationToken)
        {
            var items = await _context.Items
                .AsNoTracking()
                .Include(item => item.MaterialScope)
                .Include(item => item.MaterialGroup)
                .Include(item => item.MaterialSubgroup)
                .Include(item => item.MaterialSpecialCode)
                .Include(item => item.MaterialCategory)
                .OrderByDescending(i => i.Id)
                .ToListAsync(cancellationToken);

            var stockGroups = await _context.ItemMovements
                .GroupBy(m => new { m.ItemId, m.WarehouseId })
                .Select(g => new
                {
                    g.Key.ItemId,
                    g.Key.WarehouseId,
                    Stock = (g.Where(x => x.MovementType == ItemMovementType.In).Sum(x => (decimal?)x.Quantity) ?? 0)
                          - (g.Where(x => x.MovementType == ItemMovementType.Out).Sum(x => (decimal?)x.Quantity) ?? 0)
                })
                .ToListAsync(cancellationToken);

            var warehouses = await _context.Warehouses.ToDictionaryAsync(w => w.Id, cancellationToken);
            var defaultImages = await EntityAttachmentIcons.GetDefaultImagesAsync(
                _context,
                "items",
                items.Select(item => item.Id).ToArray(),
                cancellationToken);

            var result = items.Select(item =>
            {
                var whStocks = stockGroups
                    .Where(s => s.ItemId == item.Id && s.Stock != 0)
                    .Select(s =>
                    {
                        warehouses.TryGetValue(s.WarehouseId, out var wh);
                        return new
                        {
                            s.WarehouseId,
                            WarehouseCode = wh?.Code ?? "",
                            WarehouseName = wh?.Name ?? "",
                            s.Stock
                        };
                    })
                    .OrderBy(w => w.WarehouseCode)
                    .ToList();

                var totalStock = whStocks.Sum(w => w.Stock);

                return new
                {
                    item.Id,
                    item.Code,
                    item.Name,
                    item.Unit,
                    item.Category,
                    MaterialCategory = item.MaterialCategory is null ? "" : $"{item.MaterialCategory.Code} - {item.MaterialCategory.Name}",
                    item.MaterialCategoryId,
                    item.ManufacturerCode,
                    item.SpecialCode1,
                    item.SpecialCode2,
                    item.SpecialCode3,
                    item.SpecialCode4,
                    item.SpecialCode5,
                    item.SpecialCode6,
                    item.SpecialCode7,
                    item.SpecialCode8,
                    item.SpecialCode9,
                    item.SpecialCode10,
                    item.SpecialCode11,
                    item.SpecialCode12,
                    MaterialScope = item.MaterialScope is null ? "" : $"{item.MaterialScope.Code} - {item.MaterialScope.Name}",
                    MaterialGroup = item.MaterialGroup is null ? "" : $"{item.MaterialGroup.Code} - {item.MaterialGroup.Name}",
                    MaterialSubgroup = item.MaterialSubgroup is null ? "" : $"{item.MaterialSubgroup.Code} - {item.MaterialSubgroup.Name}",
                    MaterialSpecialCode = item.MaterialSpecialCode is null
                        ? ""
                        : $"{item.MaterialSpecialCode.GroupCode} · {item.MaterialSpecialCode.Code} - {item.MaterialSpecialCode.Name}",
                    item.MaterialScopeId,
                    item.MaterialGroupId,
                    item.MaterialSubgroupId,
                    item.MaterialSpecialCodeId,
                    item.MinimumStockLevel,
                    TotalStock = totalStock,
                    WarehouseStocks = whStocks,
                    item.IsActive,
                    item.IsDefault,
                    item.SourceType,
                    item.ExternalReferenceId,
                    DefaultImageDataUrl = defaultImages.GetValueOrDefault(item.Id),
                    item.CreatedAt
                };
            }).ToList();

            return Ok(result);
        }

        [HttpGet("paged")]
        public async Task<ActionResult<ItemPickerPageDto>> GetPagedItems(
            [FromQuery] string? search = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);
            search = search?.Trim();

            var query = _context.Items
                .AsNoTracking()
                .Where(i => i.IsActive);

            if (!string.IsNullOrEmpty(search))
            {
                query = query.Where(i => i.Code.Contains(search) || i.Name.Contains(search));
            }

            var totalCount = await query.CountAsync();
            var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
            page = totalPages == 0 ? 1 : Math.Min(page, totalPages);

            var items = await query
                .OrderBy(i => i.Code)
                .ThenBy(i => i.Id)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(i => new ItemPickerItemDto(i.Id, i.Code, i.Name, i.Unit, 0))
                .ToListAsync();

            return Ok(new ItemPickerPageDto(totalCount, page, pageSize, totalPages, items));
        }

        [HttpGet("warehouse-stock")]
        public async Task<ActionResult<WarehouseItemsPageDto>> GetWarehouseItems(
            [FromQuery] int warehouseId,
            [FromQuery] string? search = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);
            search = search?.Trim();

            var itemIds = _context.ItemMovements
                .AsNoTracking()
                .Where(m => m.WarehouseId == warehouseId)
                .Select(m => m.ItemId)
                .Distinct();

            var query = _context.Items
                .AsNoTracking()
                .Where(i => i.IsActive && itemIds.Contains(i.Id));

            if (!string.IsNullOrEmpty(search))
            {
                query = query.Where(i => i.Code.Contains(search) || i.Name.Contains(search));
            }

            var totalCount = await query.CountAsync();
            var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
            page = totalPages == 0 ? 1 : Math.Min(page, totalPages);
            var items = await query
                .OrderBy(i => i.Code)
                .ThenBy(i => i.Id)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(i => new WarehouseStockItemDto(
                    i.Id,
                    i.Code,
                    i.Name,
                    i.Unit,
                    (_context.ItemMovements
                        .Where(m => m.WarehouseId == warehouseId && m.ItemId == i.Id && m.MovementType == ItemMovementType.In)
                        .Sum(m => (decimal?)m.Quantity) ?? 0)
                    - (_context.ItemMovements
                        .Where(m => m.WarehouseId == warehouseId && m.ItemId == i.Id && m.MovementType == ItemMovementType.Out)
                        .Sum(m => (decimal?)m.Quantity) ?? 0)))
                .ToListAsync();

            return Ok(new WarehouseItemsPageDto(totalCount, page, pageSize, totalPages, items));
        }

        // 2. Yeni malzeme ekle (POST: api/items)
        [HttpPost]
        public async Task<ActionResult<Item>> CreateItem(Item item)
        {
            NormalizeMaterialClassification(item);
            var classificationError = await ValidateMaterialClassificationAsync(item);
            if (classificationError is not null) return BadRequest(classificationError);

            item.CreatedAt = DateTime.UtcNow;
            if (item.IsDefault)
            {
                var existingDefaults = await _context.Items.Where(existing => existing.IsDefault).ToListAsync();
                foreach (var existing in existingDefaults) existing.IsDefault = false;
            }
            _context.Items.Add(item);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetItems), new { id = item.Id }, item);
        }

        // 3. Var olan malzemeyi güncelle (PUT: api/items/5)
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateItem(int id, Item updatedItem)
        {
            var existing = await _context.Items.FindAsync(id);
            if (existing == null)
            {
                return NotFound("Malzeme bulunamadı.");
            }

            NormalizeMaterialClassification(updatedItem);
            var classificationError = await ValidateMaterialClassificationAsync(updatedItem);
            if (classificationError is not null) return BadRequest(classificationError);

            existing.Code = updatedItem.Code;
            existing.Name = updatedItem.Name;
            existing.Unit = updatedItem.Unit;
            existing.Category = updatedItem.Category;
            existing.ManufacturerCode = updatedItem.ManufacturerCode;
            existing.SpecialCode1 = updatedItem.SpecialCode1;
            existing.SpecialCode2 = updatedItem.SpecialCode2;
            existing.SpecialCode3 = updatedItem.SpecialCode3;
            existing.SpecialCode4 = updatedItem.SpecialCode4;
            existing.SpecialCode5 = updatedItem.SpecialCode5;
            existing.SpecialCode6 = updatedItem.SpecialCode6;
            existing.SpecialCode7 = updatedItem.SpecialCode7;
            existing.SpecialCode8 = updatedItem.SpecialCode8;
            existing.SpecialCode9 = updatedItem.SpecialCode9;
            existing.SpecialCode10 = updatedItem.SpecialCode10;
            existing.SpecialCode11 = updatedItem.SpecialCode11;
            existing.SpecialCode12 = updatedItem.SpecialCode12;
            existing.MaterialScopeId = updatedItem.MaterialScopeId;
            existing.MaterialGroupId = updatedItem.MaterialGroupId;
            existing.MaterialSubgroupId = updatedItem.MaterialSubgroupId;
            existing.MaterialSpecialCodeId = updatedItem.MaterialSpecialCodeId;
            existing.MaterialCategoryId = updatedItem.MaterialCategoryId;
            existing.MinimumStockLevel = updatedItem.MinimumStockLevel;
            existing.IsActive = updatedItem.IsActive;
            existing.IsDefault = existing.IsActive && updatedItem.IsDefault;
            if (existing.IsDefault)
            {
                var existingDefaults = await _context.Items.Where(item => item.IsDefault && item.Id != id).ToListAsync();
                foreach (var item in existingDefaults) item.IsDefault = false;
            }
            existing.SourceType = updatedItem.SourceType;
            existing.ExternalReferenceId = updatedItem.ExternalReferenceId;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        private static void NormalizeMaterialClassification(Item item)
        {
            if (item.MaterialScopeId <= 0) item.MaterialScopeId = null;
            if (item.MaterialGroupId <= 0) item.MaterialGroupId = null;
            if (item.MaterialSubgroupId <= 0) item.MaterialSubgroupId = null;
            if (item.MaterialSpecialCodeId <= 0) item.MaterialSpecialCodeId = null;
            if (item.MaterialCategoryId <= 0) item.MaterialCategoryId = null;
        }

        private async Task<string?> ValidateMaterialClassificationAsync(Item item)
        {
            if (item.MaterialScopeId.HasValue &&
                !await _context.MaterialScopes.AnyAsync(scope => scope.Id == item.MaterialScopeId.Value))
                return "Geçerli bir kapsam seçin.";

            if (item.MaterialGroupId.HasValue)
            {
                var groupScopeId = await _context.MaterialGroups
                    .Where(group => group.Id == item.MaterialGroupId.Value)
                    .Select(group => (int?)group.MaterialScopeId)
                    .SingleOrDefaultAsync();
                if (!groupScopeId.HasValue) return "Geçerli bir grup seçin.";
                if (groupScopeId != item.MaterialScopeId) return "Grup seçilen kapsamla eşleşmiyor.";
            }

            if (item.MaterialSubgroupId.HasValue)
            {
                var subgroupGroupId = await _context.MaterialSubgroups
                    .Where(subgroup => subgroup.Id == item.MaterialSubgroupId.Value)
                    .Select(subgroup => (int?)subgroup.MaterialGroupId)
                    .SingleOrDefaultAsync();
                if (!subgroupGroupId.HasValue) return "Geçerli bir alt grup seçin.";
                if (subgroupGroupId != item.MaterialGroupId) return "Alt grup seçilen grupla eşleşmiyor.";
            }

            if (item.MaterialSpecialCodeId.HasValue &&
                !await _context.MaterialSpecialCodes.AnyAsync(code => code.Id == item.MaterialSpecialCodeId.Value))
                return "Geçerli bir özel kod seçin.";
            if (item.MaterialCategoryId.HasValue &&
                !await _context.MaterialCategories.AnyAsync(category => category.Id == item.MaterialCategoryId.Value))
                return "Geçerli bir kategori seçin.";

            return null;
        }
    }

    public sealed record WarehouseItemsPageDto(
        int TotalCount,
        int Page,
        int PageSize,
        int TotalPages,
        IReadOnlyList<WarehouseStockItemDto> Items);

    public sealed record WarehouseStockItemDto(
        int Id,
        string Code,
        string Name,
        string Unit,
        decimal CurrentStock);

    public sealed record ItemPickerPageDto(
        int TotalCount,
        int Page,
        int PageSize,
        int TotalPages,
        IReadOnlyList<ItemPickerItemDto> Items);

    public sealed record ItemPickerItemDto(
        int Id,
        string Code,
        string Name,
        string Unit,
        decimal CurrentStock);
}
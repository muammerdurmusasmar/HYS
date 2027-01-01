using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/material-recipes")]
public sealed class MaterialRecipesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<MaterialRecipeDto>>> GetAll(CancellationToken cancellationToken)
    {
        var recipes = await db.MaterialRecipes
            .AsNoTracking()
            .Include(recipe => recipe.OutputItem)
            .Include(recipe => recipe.Lines)
                .ThenInclude(line => line.ComponentItem)
            .OrderBy(recipe => recipe.OutputItem!.Code)
            .ToListAsync(cancellationToken);

        return Ok(recipes.Select(ToDto));
    }

    [HttpGet("by-item/{itemId:int}")]
    public async Task<ActionResult<MaterialRecipeDto?>> GetByItem(int itemId, CancellationToken cancellationToken)
    {
        var recipe = await db.MaterialRecipes
            .AsNoTracking()
            .Include(value => value.OutputItem)
            .Include(value => value.Lines)
                .ThenInclude(line => line.ComponentItem)
            .FirstOrDefaultAsync(value => value.OutputItemId == itemId, cancellationToken);

        return Ok(recipe is null ? null : ToDto(recipe));
    }

    [HttpPut("by-item/{itemId:int}")]
    public async Task<ActionResult<MaterialRecipeDto>> SaveByItem(
        int itemId,
        [FromBody] SaveMaterialRecipeRequest request,
        CancellationToken cancellationToken)
    {
        var outputItem = await db.Items.FirstOrDefaultAsync(item => item.Id == itemId, cancellationToken);
        if (outputItem is null) return NotFound("Mamül/yarı mamül malzeme kartı bulunamadı.");

        if (!IsRecipeOutput(outputItem.Category))
            return BadRequest("Reçete yalnızca Mamül veya Yarı Mamül kategori kartlarında kullanılabilir.");
        if (!outputItem.IsActive && request.IsActive)
            return BadRequest("Pasif malzeme reçetesi etkinleştirilemez.");

        if (!outputItem.IsActive)
        {
            var inactiveOutputRecipe = await db.MaterialRecipes
                .Include(recipe => recipe.OutputItem)
                .Include(recipe => recipe.Lines)
                    .ThenInclude(line => line.ComponentItem)
                .FirstOrDefaultAsync(recipe => recipe.OutputItemId == itemId, cancellationToken);

            if (inactiveOutputRecipe is null) return NoContent();
            inactiveOutputRecipe.IsActive = false;
            await db.SaveChangesAsync(cancellationToken);
            return Ok(ToDto(inactiveOutputRecipe));
        }

        var normalizedLines = await NormalizeLinesAsync(itemId, request.Lines, cancellationToken);
        if (normalizedLines.Error is not null) return BadRequest(normalizedLines.Error);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var recipe = await db.MaterialRecipes
            .Include(value => value.Lines)
            .FirstOrDefaultAsync(value => value.OutputItemId == itemId, cancellationToken);

        if (recipe is null)
        {
            recipe = new MaterialRecipe
            {
                OutputItemId = itemId,
                Name = string.IsNullOrWhiteSpace(request.Name) ? outputItem.Name : request.Name.Trim(),
                OutputQuantity = request.OutputQuantity <= 0 ? 1 : request.OutputQuantity,
                IsActive = request.IsActive,
            };
            db.MaterialRecipes.Add(recipe);
            await db.SaveChangesAsync(cancellationToken);
        }
        else
        {
            recipe.Name = string.IsNullOrWhiteSpace(request.Name) ? outputItem.Name : request.Name.Trim();
            recipe.OutputQuantity = request.OutputQuantity <= 0 ? 1 : request.OutputQuantity;
            recipe.IsActive = request.IsActive;
            db.MaterialRecipeLines.RemoveRange(recipe.Lines);
            await db.SaveChangesAsync(cancellationToken);
        }

        for (var index = 0; index < normalizedLines.Lines.Count; index++)
        {
            var line = normalizedLines.Lines[index];
            db.MaterialRecipeLines.Add(new MaterialRecipeLine
            {
                RecipeId = recipe.Id,
                ComponentItemId = line.ComponentItemId,
                Quantity = line.Quantity,
                Unit = line.Unit,
                SortOrder = index,
            });
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        await db.Entry(recipe).Reference(value => value.OutputItem).LoadAsync(cancellationToken);
        await db.Entry(recipe).Collection(value => value.Lines).LoadAsync(cancellationToken);
        foreach (var line in recipe.Lines)
            await db.Entry(line).Reference(value => value.ComponentItem).LoadAsync(cancellationToken);

        return Ok(ToDto(recipe));
    }

    private async Task<(List<SaveMaterialRecipeLineRequest> Lines, string? Error)> NormalizeLinesAsync(
        int outputItemId,
        IReadOnlyCollection<SaveMaterialRecipeLineRequest>? lines,
        CancellationToken cancellationToken)
    {
        var result = lines?.ToList() ?? [];
        if (result.Count == 0) return (result, null);
        if (result.Any(line => line.ComponentItemId <= 0)) return (result, "Reçete satırında malzeme seçilmelidir.");
        if (result.Any(line => line.ComponentItemId == outputItemId))
            return (result, "Bir malzeme kendi reçetesinde kullanılamaz.");
        if (result.Any(line => line.Quantity <= 0)) return (result, "Reçete miktarı sıfırdan büyük olmalıdır.");

        var ids = result.Select(line => line.ComponentItemId).Distinct().ToList();
        var activeCount = await db.Items.CountAsync(item => ids.Contains(item.Id) && item.IsActive, cancellationToken);
        if (activeCount != ids.Count) return (result, "Reçete satırındaki malzemeler aktif olmalıdır.");
        if (ids.Count != result.Count) return (result, "Bir malzeme reçetede yalnızca bir satırda kullanılabilir.");

        for (var index = 0; index < result.Count; index++)
        {
            var line = result[index];
            if (string.IsNullOrWhiteSpace(line.Unit))
                result[index] = line with { Unit = "Adet" };
            else
                result[index] = line with { Unit = line.Unit.Trim() };
        }
        return (result, null);
    }

    private static bool IsRecipeOutput(string category) =>
        category.Contains("mamül", StringComparison.OrdinalIgnoreCase) ||
        category.Contains("mamul", StringComparison.OrdinalIgnoreCase);

    private static MaterialRecipeDto ToDto(MaterialRecipe recipe) =>
        new(
            recipe.Id,
            recipe.OutputItemId,
            recipe.OutputItem?.Code,
            recipe.OutputItem?.Name,
            recipe.Name,
            recipe.OutputQuantity,
            recipe.IsActive,
            recipe.Lines
                .OrderBy(line => line.SortOrder)
                .Select(line => new MaterialRecipeLineDto(
                    line.Id,
                    line.ComponentItemId,
                    line.ComponentItem?.Code,
                    line.ComponentItem?.Name,
                    line.Quantity,
                    line.Unit,
                    line.SortOrder))
                .ToList());
}

public sealed record SaveMaterialRecipeRequest(
    string? Name,
    decimal OutputQuantity,
    bool IsActive,
    IReadOnlyCollection<SaveMaterialRecipeLineRequest>? Lines);

public sealed record SaveMaterialRecipeLineRequest(
    int ComponentItemId,
    decimal Quantity,
    string? Unit);

public sealed record MaterialRecipeLineDto(
    int Id,
    int ComponentItemId,
    string? ComponentItemCode,
    string? ComponentItemName,
    decimal Quantity,
    string Unit,
    int SortOrder);

public sealed record MaterialRecipeDto(
    int Id,
    int OutputItemId,
    string? OutputItemCode,
    string? OutputItemName,
    string? Name,
    decimal OutputQuantity,
    bool IsActive,
    IReadOnlyCollection<MaterialRecipeLineDto> Lines);

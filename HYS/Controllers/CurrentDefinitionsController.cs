using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/current-definitions")]
public sealed class CurrentDefinitionsController(AppDbContext db) : ControllerBase
{
    private static readonly HashSet<string> SupportedKinds = new(StringComparer.Ordinal)
    {
        "type",
        "category",
        "payment-method",
        "payment-term",
        "activity",
        "city",
        "district",
    };

    [HttpGet]
    public async Task<ActionResult<IEnumerable<CurrentDefinition>>> GetAll(CancellationToken cancellationToken) =>
        await db.CurrentDefinitions
            .AsNoTracking()
            .OrderBy(definition => definition.Kind)
            .ThenBy(definition => definition.Code)
            .ToListAsync(cancellationToken);

    [HttpPost]
    public async Task<ActionResult<CurrentDefinition>> Create(
        [FromBody] SaveCurrentDefinitionRequest request,
        CancellationToken cancellationToken)
    {
        var (kind, code, name, error) = Validate(request);
        if (error is not null) return BadRequest(error);
        if (await db.CurrentDefinitions.AnyAsync(
                definition => definition.Kind == kind && definition.Code == code,
                cancellationToken))
            return Conflict("Bu tanım kodu bu listede zaten kullanılıyor.");

        var definition = new CurrentDefinition
        {
            Kind = kind!,
            Code = code!,
            Name = name!,
            IsActive = request.IsActive,
            IsDefault = request.IsDefault,
        };
        if (request.IsDefault)
        {
            var existingDefaults = await db.CurrentDefinitions
                .Where(item => item.Kind == kind && item.IsDefault)
                .ToListAsync(cancellationToken);
            foreach (var existing in existingDefaults) existing.IsDefault = false;
        }
        db.CurrentDefinitions.Add(definition);
        await db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = definition.Id }, definition);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<CurrentDefinition>> Update(
        int id,
        [FromBody] SaveCurrentDefinitionRequest request,
        CancellationToken cancellationToken)
    {
        var definition = await db.CurrentDefinitions.FindAsync([id], cancellationToken);
        if (definition is null) return NotFound("Cari tanımı bulunamadı.");

        var (kind, code, name, error) = Validate(request);
        if (error is not null) return BadRequest(error);
        if (kind != definition.Kind) return BadRequest("Tanım türü değiştirilemez.");
        if (await db.CurrentDefinitions.AnyAsync(
                item => item.Kind == kind && item.Code == code && item.Id != id,
                cancellationToken))
            return Conflict("Bu tanım kodu bu listede zaten kullanılıyor.");

        definition.Code = code!;
        definition.Name = name!;
        definition.IsActive = request.IsActive;
        definition.IsDefault = request.IsActive && request.IsDefault;
        if (definition.IsDefault)
        {
            var existingDefaults = await db.CurrentDefinitions
                .Where(item => item.Kind == kind && item.IsDefault && item.Id != id)
                .ToListAsync(cancellationToken);
            foreach (var existing in existingDefaults) existing.IsDefault = false;
        }
        await db.SaveChangesAsync(cancellationToken);
        return Ok(definition);
    }

    private static (string? Kind, string? Code, string? Name, string? Error) Validate(
        SaveCurrentDefinitionRequest request)
    {
        var kind = request.Kind?.Trim().ToLowerInvariant();
        var code = request.Code?.Trim();
        var name = request.Name?.Trim();
        if (kind is null || !SupportedKinds.Contains(kind))
            return (null, null, null, "Geçersiz cari tanım türü.");
        if (string.IsNullOrWhiteSpace(code)) return (null, null, null, "Kod zorunludur.");
        if (code.Length > 40) return (null, null, null, "Kod en fazla 40 karakter olabilir.");
        if (string.IsNullOrWhiteSpace(name)) return (null, null, null, "Tanım adı zorunludur.");
        if (name.Length > 150) return (null, null, null, "Tanım adı en fazla 150 karakter olabilir.");
        if ((kind is "city" or "district") && name.Length > 100)
            return (null, null, null, "Şehir ve ilçe adları en fazla 100 karakter olabilir.");
        return (kind, code, name, null);
    }
}

public sealed record SaveCurrentDefinitionRequest(string? Kind, string? Code, string? Name, bool IsActive, bool IsDefault = false);

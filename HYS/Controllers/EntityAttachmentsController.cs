using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/entity-attachments/{ownerType}/{ownerId:int}")]
public sealed class EntityAttachmentsController(AppDbContext db) : ControllerBase
{
    private const long MaximumFileSize = 10 * 1024 * 1024;
    private static readonly IReadOnlyDictionary<string, string> SupportedFileTypes =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [".pdf"] = "application/pdf",
            [".png"] = "image/png",
            [".jpg"] = "image/jpeg",
            [".jpeg"] = "image/jpeg",
            [".gif"] = "image/gif",
            [".webp"] = "image/webp",
            [".doc"] = "application/msword",
            [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            [".xls"] = "application/vnd.ms-excel",
            [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            [".csv"] = "text/csv",
            [".txt"] = "text/plain",
        };

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<EntityAttachmentDto>>> GetAll(
        string ownerType,
        int ownerId,
        CancellationToken cancellationToken)
    {
        ownerType = NormalizeOwnerType(ownerType);
        if (ownerType.Length == 0) return BadRequest("Geçersiz kayıt türü.");
        if (!await OwnerExists(ownerType, ownerId, cancellationToken)) return NotFound("Kayıt bulunamadı.");

        var attachments = await db.EntityAttachments
            .AsNoTracking()
            .Where(item => item.OwnerType == ownerType && item.OwnerId == ownerId)
            .OrderByDescending(item => item.IsDefault)
            .ThenByDescending(item => item.IsDefaultIcon)
            .ThenByDescending(item => item.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        return Ok(attachments.Select(ToDto).ToList());
    }

    [HttpPost]
    [RequestSizeLimit(MaximumFileSize + 1024 * 1024)]
    public async Task<ActionResult<EntityAttachmentDto>> Upload(
        string ownerType,
        int ownerId,
        IFormFile file,
        [FromForm] bool isDefault = false,
        [FromForm] bool isDefaultIcon = false,
        CancellationToken cancellationToken = default)
    {
        ownerType = NormalizeOwnerType(ownerType);
        if (ownerType.Length == 0) return BadRequest("Geçersiz kayıt türü.");
        if (!await OwnerExists(ownerType, ownerId, cancellationToken)) return NotFound("Kayıt bulunamadı.");
        if (file is null || file.Length == 0) return BadRequest("Yüklenecek dosya seçilmedi.");
        if (file.Length > MaximumFileSize) return BadRequest("Dosya boyutu 10 MB sınırını aşamaz.");

        var fileName = Path.GetFileName(file.FileName.Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(fileName) || fileName.Any(char.IsControl))
            return BadRequest("Dosya adı geçersiz.");
        var existingFileNames = await db.EntityAttachments
            .Where(item => item.OwnerType == ownerType && item.OwnerId == ownerId)
            .Select(item => item.FileName)
            .ToListAsync(cancellationToken);
        if (existingFileNames.Contains(fileName, StringComparer.OrdinalIgnoreCase))
            return BadRequest("Bu dosya zaten eklenmiş.");
        var extension = Path.GetExtension(fileName);
        if (!SupportedFileTypes.TryGetValue(extension, out var contentType))
            return BadRequest("Bu dosya türü desteklenmiyor.");
        if (isDefaultIcon && !contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            return BadRequest("Yalnızca görseller ana liste simgesi olabilir.");

        await using var memory = new MemoryStream();
        await file.CopyToAsync(memory, cancellationToken);
        var attachment = new EntityAttachment
        {
            OwnerType = ownerType,
            OwnerId = ownerId,
            FileName = fileName,
            ContentType = contentType,
            Content = memory.ToArray(),
            IsDefault = isDefault || !await db.EntityAttachments.AnyAsync(
                item => item.OwnerType == ownerType && item.OwnerId == ownerId && item.IsDefault,
                cancellationToken),
            IsDefaultIcon = isDefaultIcon,
            CreatedAtUtc = DateTime.UtcNow,
        };

        if (attachment.FileName.Length > 255) return BadRequest("Dosya adı en fazla 255 karakter olabilir.");
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (attachment.IsDefault || attachment.IsDefaultIcon)
        {
            var defaults = await db.EntityAttachments
                .Where(item =>
                    item.OwnerType == ownerType &&
                    item.OwnerId == ownerId &&
                    ((attachment.IsDefault && item.IsDefault) || (attachment.IsDefaultIcon && item.IsDefaultIcon)))
                .ToListAsync(cancellationToken);
            foreach (var existing in defaults)
            {
                if (attachment.IsDefault && existing.IsDefault) existing.IsDefault = false;
                if (attachment.IsDefaultIcon && existing.IsDefaultIcon) existing.IsDefaultIcon = false;
            }
            if (defaults.Count > 0) await db.SaveChangesAsync(cancellationToken);
        }

        db.EntityAttachments.Add(attachment);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(ToDto(attachment));
    }

    [HttpPut("{attachmentId:int}/default")]
    public async Task<ActionResult<EntityAttachmentDto>> SetDefault(
        string ownerType,
        int ownerId,
        int attachmentId,
        CancellationToken cancellationToken)
    {
        ownerType = NormalizeOwnerType(ownerType);
        var attachments = await db.EntityAttachments
            .Where(item => item.OwnerType == ownerType && item.OwnerId == ownerId)
            .ToListAsync(cancellationToken);
        var selected = attachments.FirstOrDefault(item => item.Id == attachmentId);
        if (selected is null) return NotFound("Dosya bulunamadı.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        foreach (var attachment in attachments)
            if (attachment.Id != selected.Id) attachment.IsDefault = false;
        await db.SaveChangesAsync(cancellationToken);
        selected.IsDefault = true;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(ToDto(selected));
    }

    [HttpPut("{attachmentId:int}/default-icon")]
    public async Task<ActionResult<EntityAttachmentDto>> SetDefaultIcon(
        string ownerType,
        int ownerId,
        int attachmentId,
        CancellationToken cancellationToken)
    {
        ownerType = NormalizeOwnerType(ownerType);
        if (ownerType.Length == 0) return BadRequest("Geçersiz kayıt türü.");
        var attachments = await db.EntityAttachments
            .Where(item => item.OwnerType == ownerType && item.OwnerId == ownerId)
            .ToListAsync(cancellationToken);
        var selected = attachments.FirstOrDefault(item => item.Id == attachmentId);
        if (selected is null) return NotFound("Dosya bulunamadı.");
        if (!selected.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            return BadRequest("Yalnızca görseller ana liste simgesi olabilir.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        foreach (var attachment in attachments)
            if (attachment.Id != selected.Id) attachment.IsDefaultIcon = false;
        await db.SaveChangesAsync(cancellationToken);
        selected.IsDefaultIcon = true;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(ToDto(selected));
    }

    [HttpGet("{attachmentId:int}/content")]
    public async Task<IActionResult> GetContent(
        string ownerType,
        int ownerId,
        int attachmentId,
        CancellationToken cancellationToken)
    {
        ownerType = NormalizeOwnerType(ownerType);
        var attachment = await db.EntityAttachments
            .AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == attachmentId && item.OwnerType == ownerType && item.OwnerId == ownerId,
                cancellationToken);
        if (attachment is null) return NotFound("Dosya bulunamadı.");

        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(attachment.Content, attachment.ContentType);
    }

    [HttpDelete("{attachmentId:int}")]
    public async Task<IActionResult> Delete(
        string ownerType,
        int ownerId,
        int attachmentId,
        CancellationToken cancellationToken)
    {
        ownerType = NormalizeOwnerType(ownerType);
        var attachment = await db.EntityAttachments.FirstOrDefaultAsync(
            item => item.Id == attachmentId && item.OwnerType == ownerType && item.OwnerId == ownerId,
            cancellationToken);
        if (attachment is null) return NotFound("Dosya bulunamadı.");

        db.EntityAttachments.Remove(attachment);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private async Task<bool> OwnerExists(string ownerType, int ownerId, CancellationToken cancellationToken) =>
        ownerType switch
        {
            "items" => await db.Items.AnyAsync(item => item.Id == ownerId, cancellationToken),
            "warehouses" => await db.Warehouses.AnyAsync(item => item.Id == ownerId, cancellationToken),
            "currents" => await db.CurrentAccounts.AnyAsync(item => item.Id == ownerId, cancellationToken),
            "assets" => await db.FixedAssets.AnyAsync(item => item.Id == ownerId, cancellationToken),
            "personnel" => await db.Personnel.AnyAsync(item => item.Id == ownerId, cancellationToken),
            _ => false,
        };

    private static string NormalizeOwnerType(string ownerType) =>
        ownerType.Trim().ToLowerInvariant() is "items" or "warehouses" or "currents" or "assets" or "personnel"
            ? ownerType.Trim().ToLowerInvariant()
            : string.Empty;

    private static EntityAttachmentDto ToDto(EntityAttachment attachment) =>
        new(
            attachment.Id,
            attachment.FileName,
            attachment.ContentType,
            attachment.IsDefault,
            attachment.IsDefaultIcon,
            attachment.CreatedAtUtc,
            attachment.Content.Length);
}

public sealed record EntityAttachmentDto(
    int Id,
    string FileName,
    string ContentType,
    bool IsDefault,
    bool IsDefaultIcon,
    DateTime CreatedAtUtc,
    long FileSize);

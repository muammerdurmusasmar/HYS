using System.ComponentModel.DataAnnotations;

namespace HYS.Models;

public sealed class EntityAttachment
{
    public int Id { get; set; }

    [Required, MaxLength(20)]
    public string OwnerType { get; set; } = string.Empty;

    public int OwnerId { get; set; }

    [Required, MaxLength(255)]
    public string FileName { get; set; } = string.Empty;

    [Required, MaxLength(127)]
    public string ContentType { get; set; } = string.Empty;

    public byte[] Content { get; set; } = [];
    public bool IsDefault { get; set; }
    public bool IsDefaultIcon { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

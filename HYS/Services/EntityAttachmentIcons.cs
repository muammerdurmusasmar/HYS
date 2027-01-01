using HYS.Data;
using Microsoft.EntityFrameworkCore;

namespace HYS.Services;

public static class EntityAttachmentIcons
{
    public static async Task<IReadOnlyDictionary<int, string>> GetDefaultImagesAsync(
        AppDbContext db,
        string ownerType,
        IReadOnlyCollection<int> ownerIds,
        CancellationToken cancellationToken)
    {
        if (ownerIds.Count == 0) return new Dictionary<int, string>();

        var images = await db.EntityAttachments
            .AsNoTracking()
            .Where(attachment =>
                attachment.OwnerType == ownerType &&
                attachment.IsDefaultIcon &&
                attachment.ContentType.StartsWith("image/") &&
                ownerIds.Contains(attachment.OwnerId))
            .OrderByDescending(attachment => attachment.CreatedAtUtc)
            .ThenByDescending(attachment => attachment.Id)
            .Select(attachment => new
            {
                attachment.OwnerId,
                attachment.ContentType,
                attachment.Content,
            })
            .ToListAsync(cancellationToken);

        var result = new Dictionary<int, string>();
        foreach (var image in images)
        {
            if (!result.ContainsKey(image.OwnerId))
            {
                result.Add(
                    image.OwnerId,
                    $"data:{image.ContentType};base64,{Convert.ToBase64String(image.Content)}");
            }
        }

        return result;
    }
}

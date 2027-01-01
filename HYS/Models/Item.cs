using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models
{
    public class Item
    {
        public int Id { get; set; }
        public string Code { get; set; } = string.Empty;        // Malzeme Kodu (Örn: MLZ-001)
        public string Name { get; set; } = string.Empty;        // Malzeme Adı
        public string Unit { get; set; } = "Adet";              // Birim (Adet, Kg, Metre, Kutu...)
        public string Category { get; set; } = "Genel";         // Tür (Sarf Malzeme, Demirbaş, Hizmet...)

        public int? MaterialCategoryId { get; set; }
        public MaterialCategory? MaterialCategory { get; set; }
        public int? MaterialScopeId { get; set; }
        public MaterialScope? MaterialScope { get; set; }
        public int? MaterialGroupId { get; set; }
        public MaterialGroup? MaterialGroup { get; set; }
        public int? MaterialSubgroupId { get; set; }
        public MaterialSubgroup? MaterialSubgroup { get; set; }
        public int? MaterialSpecialCodeId { get; set; }
        public MaterialSpecialCode? MaterialSpecialCode { get; set; }

        [MaxLength(100)]
        public string? ManufacturerCode { get; set; }
        [MaxLength(100)]
        public string? SpecialCode1 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode2 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode3 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode4 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode5 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode6 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode7 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode8 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode9 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode10 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode11 { get; set; }
        [MaxLength(100)]
        public string? SpecialCode12 { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal MinimumStockLevel { get; set; } = 0;     // Kritik stok sınırı (İleride AI uyarısı için)

        public bool IsActive { get; set; } = true;
        public bool IsDefault { get; set; }

        // Parametrik takip alanları (Kural 2)
        public DataSourceType SourceType { get; set; } = DataSourceType.Manual;
        public string? ExternalReferenceId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
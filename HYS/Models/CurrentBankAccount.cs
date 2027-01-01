using System.ComponentModel.DataAnnotations;

namespace HYS.Models;

public sealed class CurrentBankAccount
{
    public int Id { get; set; }

    public int CurrentId { get; set; }
    public CurrentAccount Current { get; set; } = null!;

    public int BankDefinitionId { get; set; }
    public FinanceDefinition BankDefinition { get; set; } = null!;

    [MaxLength(150)]
    public string? BranchName { get; set; }

    [MaxLength(50)]
    public string? AccountNumber { get; set; }

    [MaxLength(34)]
    public string? Iban { get; set; }

    [MaxLength(3)]
    public string? CurrencyCode { get; set; }

    public bool IsDefault { get; set; }
}

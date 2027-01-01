using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

namespace HYS.Controllers;

[ApiController]
[Route("api/currents")]
public sealed class CurrentsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<CurrentAccountDto>>> GetAll(CancellationToken cancellationToken)
    {
        var currents = await QueryCurrents()
            .OrderBy(current => current.Code)
            .ToListAsync(cancellationToken);
        var defaultImages = await EntityAttachmentIcons.GetDefaultImagesAsync(
            db,
            "currents",
            currents.Select(current => current.Id).ToArray(),
            cancellationToken);
        return Ok(currents.Select(current => ToDto(current) with
        {
            DefaultImageDataUrl = defaultImages.GetValueOrDefault(current.Id),
        }));
    }

    [HttpGet("lookups")]
    public async Task<ActionResult<IEnumerable<CurrentLookupDto>>> GetLookups(CancellationToken cancellationToken) =>
        Ok(await db.CurrentAccounts
            .AsNoTracking()
            .Where(current => current.IsActive)
            .OrderBy(current => current.Code)
            .Select(current => new CurrentLookupDto(current.Id, current.Code, current.Name))
            .ToListAsync(cancellationToken));

    [HttpPost]
    public async Task<ActionResult<CurrentAccountDto>> Create(
        [FromBody] SaveCurrentAccountRequest request,
        CancellationToken cancellationToken)
    {
        var error = await ValidateAsync(request, null, cancellationToken);
        if (error is not null) return BadRequest(error);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var current = new CurrentAccount();
        Apply(current, request);
        await SetPaymentNamesAsync(current, request, cancellationToken);
        await SetCountryNameAsync(current, request, cancellationToken);
        current.CreatedAtUtc = DateTime.UtcNow;
        db.CurrentAccounts.Add(current);
        await db.SaveChangesAsync(cancellationToken);
        await SaveBankAccountsAsync(current.Id, request.BankAccounts, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var saved = await QueryCurrents().SingleAsync(item => item.Id == current.Id, cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = current.Id }, ToDto(saved));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<CurrentAccountDto>> Update(
        int id,
        [FromBody] SaveCurrentAccountRequest request,
        CancellationToken cancellationToken)
    {
        var current = await db.CurrentAccounts.FindAsync([id], cancellationToken);
        if (current is null) return NotFound("Cari kaydı bulunamadı.");

        var error = await ValidateAsync(request, id, cancellationToken);
        if (error is not null) return BadRequest(error);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        Apply(current, request);
        await SetPaymentNamesAsync(current, request, cancellationToken);
        await SetCountryNameAsync(current, request, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await SaveBankAccountsAsync(id, request.BankAccounts, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var saved = await QueryCurrents().SingleAsync(item => item.Id == id, cancellationToken);
        return Ok(ToDto(saved));
    }

    private IQueryable<CurrentAccount> QueryCurrents() =>
        db.CurrentAccounts
            .AsNoTracking()
            .Include(current => current.Type)
            .Include(current => current.Category)
            .Include(current => current.Activity)
            .Include(current => current.PaymentMethod)
            .Include(current => current.PaymentTerm)
            .Include(current => current.BankAccounts)
                .ThenInclude(account => account.BankDefinition);

    private async Task<string?> ValidateAsync(
        SaveCurrentAccountRequest request,
        int? excludedId,
        CancellationToken cancellationToken)
    {
        var code = request.Code?.Trim();
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(code)) return "Cari kodu zorunludur.";
        if (code.Length > 40) return "Cari kodu en fazla 40 karakter olabilir.";
        if (string.IsNullOrWhiteSpace(name)) return "Cari adı zorunludur.";
        if (name.Length > 150) return "Cari adı en fazla 150 karakter olabilir.";
        if (request.CountryId is <= 0) return "Ülke seçimi geçersiz.";
        if (!string.IsNullOrWhiteSpace(request.Email) &&
            !System.Net.Mail.MailAddress.TryCreate(request.Email.Trim(), out _))
            return "E-posta adresi geçerli değil.";
        if (await db.CurrentAccounts.AnyAsync(
                current => current.Code == code && current.Id != excludedId,
                cancellationToken))
            return "Bu cari kodu zaten kullanılıyor.";

        if (!await IsActiveDefinitionAsync(request.TypeId, "type", cancellationToken))
            return "Seçilen cari tipi bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.CategoryId, "category", cancellationToken))
            return "Seçilen cari kategorisi bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.ActivityId, "activity", cancellationToken) &&
            (excludedId is null || !await db.CurrentAccounts.AnyAsync(
                current => current.Id == excludedId && current.ActivityId == request.ActivityId,
                cancellationToken)))
            return "Seçilen faaliyet bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.PaymentMethodId, "payment-method", cancellationToken))
            return "Seçilen ödeme şekli bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.PaymentTermId, "payment-term", cancellationToken))
            return "Seçilen ödeme vadesi bulunamadı veya kullanım dışı.";
        if (request.CountryId is not null &&
            !await IsCountryDefinitionOrExistingAsync(request.CountryId.Value, excludedId, cancellationToken))
            return "Seçilen ülke bulunamadı veya kullanım dışı.";
        if (request.CountryId is null &&
            !string.IsNullOrWhiteSpace(request.Country) &&
            (excludedId is null || !await db.CurrentAccounts.AnyAsync(
                current => current.Id == excludedId && current.Country == request.Country.Trim(),
                cancellationToken)))
            return "Ülke tanımlardan seçilmelidir.";
        if (!await IsLocationDefinitionOrExistingAsync(request.City, "city", excludedId, cancellationToken))
            return "Seçilen şehir tanımlar arasında bulunamadı.";
        if (!await IsLocationDefinitionOrExistingAsync(request.District, "district", excludedId, cancellationToken))
            return "Seçilen ilçe tanımlar arasında bulunamadı.";

        var bankAccountError = await ValidateBankAccountsAsync(request.BankAccounts, excludedId, cancellationToken);
        if (bankAccountError is not null) return bankAccountError;

        return null;
    }

    private async Task<string?> ValidateBankAccountsAsync(
        IReadOnlyCollection<SaveCurrentBankAccountRequest>? requestedAccounts,
        int? currentId,
        CancellationToken cancellationToken)
    {
        if (requestedAccounts is null) return null;

        var accounts = requestedAccounts.Where(account => !IsEmpty(account)).ToList();
        if (accounts.Count(account => account.IsDefault) > 1)
            return "Bir cari için yalnızca bir banka hesabı varsayılan seçilebilir.";

        var duplicateIds = accounts.Where(account => account.Id is not null)
            .GroupBy(account => account.Id)
            .Any(group => group.Count() > 1);
        if (duplicateIds) return "Aynı banka hesabı birden fazla kez gönderilemez.";

        var existingIds = accounts.Where(account => account.Id is not null)
            .Select(account => account.Id!.Value)
            .ToArray();
        var existingBankDefinitionsByAccount = new Dictionary<int, int>();
        if (existingIds.Length > 0)
        {
            if (currentId is null) return "Yeni cari için mevcut banka hesabı kullanılamaz.";
            existingBankDefinitionsByAccount = await db.CurrentBankAccounts
                .Where(account => existingIds.Contains(account.Id) && account.CurrentId == currentId)
                .ToDictionaryAsync(account => account.Id, account => account.BankDefinitionId, cancellationToken);
            if (existingBankDefinitionsByAccount.Count != existingIds.Length)
                return "Banka hesabı bu cari kaydına ait değil.";
        }

        if (accounts.Any(account =>
                account.BankDefinitionId is null &&
                (!string.IsNullOrWhiteSpace(account.BranchName) ||
                 !string.IsNullOrWhiteSpace(account.AccountNumber) ||
                 !string.IsNullOrWhiteSpace(account.Iban) ||
                 !string.IsNullOrWhiteSpace(account.CurrencyCode) ||
                 account.IsDefault)))
            return "Banka bilgisi girilen her satırda banka seçilmelidir.";

        var bankIds = accounts.Where(account => account.BankDefinitionId is not null)
            .Select(account => account.BankDefinitionId!.Value)
            .Distinct()
            .ToArray();
        if (bankIds.Length == 0) return null;

        var activeBankIds = await db.FinanceDefinitions
            .Where(definition =>
                bankIds.Contains(definition.Id) &&
                definition.Kind == FinanceDefinitionKinds.Bank &&
                definition.IsActive)
            .Select(definition => definition.Id)
            .ToListAsync(cancellationToken);
        var inactiveExistingBankIds = accounts
            .Where(account =>
                account.Id is not null &&
                existingBankDefinitionsByAccount.TryGetValue(account.Id.Value, out var existingBankId) &&
                existingBankId == account.BankDefinitionId)
            .Select(account => account.BankDefinitionId!.Value)
            .Distinct()
            .ToArray();
        if (bankIds.Except(activeBankIds.Concat(inactiveExistingBankIds)).Any())
            return "Seçilen banka tanımı bulunamadı veya kullanım dışı.";

        return null;
    }

    private async Task SaveBankAccountsAsync(
        int currentId,
        IReadOnlyCollection<SaveCurrentBankAccountRequest>? requestedAccounts,
        CancellationToken cancellationToken)
    {
        if (requestedAccounts is null) return;

        var accounts = requestedAccounts.Where(account => !IsEmpty(account)).ToList();
        var existingAccounts = await db.CurrentBankAccounts
            .Where(account => account.CurrentId == currentId)
            .ToListAsync(cancellationToken);
        var requestedIds = accounts.Where(account => account.Id is not null)
            .Select(account => account.Id!.Value)
            .ToHashSet();

        var removedAccounts = existingAccounts.Where(account => !requestedIds.Contains(account.Id)).ToList();
        db.CurrentBankAccounts.RemoveRange(removedAccounts);
        var existingDefault = existingAccounts.SingleOrDefault(account => account.IsDefault);
        var requestedDefault = accounts.SingleOrDefault(account => account.IsDefault);
        if (existingDefault is not null && requestedDefault?.Id != existingDefault.Id)
        {
            existingDefault.IsDefault = false;
            await db.SaveChangesAsync(cancellationToken);
        }

        foreach (var request in accounts)
        {
            var account = request.Id is null
                ? new CurrentBankAccount { CurrentId = currentId }
                : existingAccounts.Single(existing => existing.Id == request.Id.Value);
            account.BankDefinitionId = request.BankDefinitionId!.Value;
            account.BranchName = Clean(request.BranchName);
            account.AccountNumber = Clean(request.AccountNumber);
            account.Iban = Clean(request.Iban)?.Replace(" ", string.Empty, StringComparison.Ordinal);
            account.CurrencyCode = Clean(request.CurrencyCode)?.ToUpperInvariant();
            account.IsDefault = request.IsDefault;
            if (request.Id is null) db.CurrentBankAccounts.Add(account);
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static bool IsEmpty(SaveCurrentBankAccountRequest account) =>
        account.BankDefinitionId is null &&
        string.IsNullOrWhiteSpace(account.BranchName) &&
        string.IsNullOrWhiteSpace(account.AccountNumber) &&
        string.IsNullOrWhiteSpace(account.Iban) &&
        string.IsNullOrWhiteSpace(account.CurrencyCode) &&
        !account.IsDefault;

    private async Task<bool> IsActiveDefinitionAsync(int? id, string kind, CancellationToken cancellationToken) =>
        id is null || await db.CurrentDefinitions.AnyAsync(
            definition => definition.Id == id && definition.Kind == kind && definition.IsActive,
            cancellationToken);

    private async Task<bool> IsCountryDefinitionOrExistingAsync(
        int id,
        int? excludedId,
        CancellationToken cancellationToken)
    {
        if (await db.FinanceDefinitions.AnyAsync(
                definition => definition.Id == id &&
                              definition.Kind == FinanceDefinitionKinds.Country &&
                              definition.IsActive,
                cancellationToken))
            return true;

        return excludedId is not null && await db.CurrentAccounts.AnyAsync(
            current => current.Id == excludedId && current.CountryId == id,
            cancellationToken);
    }

    private async Task<bool> IsLocationDefinitionOrExistingAsync(
        string? value,
        string kind,
        int? excludedId,
        CancellationToken cancellationToken)
    {
        var name = Clean(value);
        if (name is null) return true;
        if (await db.CurrentDefinitions.AnyAsync(
                definition => definition.Kind == kind && definition.Name == name && definition.IsActive,
                cancellationToken))
            return true;
        if (excludedId is null) return false;

        return kind switch
        {
            "city" => await db.CurrentAccounts.AnyAsync(
                current => current.Id == excludedId && current.City == name,
                cancellationToken),
            "district" => await db.CurrentAccounts.AnyAsync(
                current => current.Id == excludedId && current.District == name,
                cancellationToken),
            _ => false,
        };
    }

    private static void Apply(CurrentAccount current, SaveCurrentAccountRequest request)
    {
        current.Code = request.Code!.Trim();
        current.Name = request.Name!.Trim();
        current.TypeId = request.TypeId;
        current.CategoryId = request.CategoryId;
        current.ActivityId = request.ActivityId;
        current.PaymentMethodId = request.PaymentMethodId;
        current.PaymentTermId = request.PaymentTermId;
        current.TaxNumber = Clean(request.TaxNumber);
        current.TaxOffice = Clean(request.TaxOffice);
        current.Phone1 = Clean(request.Phone1);
        current.Phone2 = Clean(request.Phone2);
        current.FaxNumber = Clean(request.FaxNumber);
        current.Email = Clean(request.Email);
        current.Address = Clean(request.Address);
        current.Country = Clean(request.Country);
        current.CountryId = request.CountryId;
        current.City = Clean(request.City);
        current.District = Clean(request.District);
        current.ResponsibleName = Clean(request.ResponsibleName);
        current.IsActive = request.IsActive;
    }

    private async Task SetCountryNameAsync(
        CurrentAccount current,
        SaveCurrentAccountRequest request,
        CancellationToken cancellationToken)
    {
        current.Country = request.CountryId is null
            ? Clean(request.Country)
            : await db.FinanceDefinitions
                .AsNoTracking()
                .Where(definition =>
                    definition.Id == request.CountryId &&
                    definition.Kind == FinanceDefinitionKinds.Country)
                .Select(definition => definition.Name)
                .SingleOrDefaultAsync(cancellationToken) ?? Clean(request.Country);
    }

    private async Task SetPaymentNamesAsync(
        CurrentAccount current,
        SaveCurrentAccountRequest request,
        CancellationToken cancellationToken)
    {
        var definitions = await db.CurrentDefinitions
            .AsNoTracking()
            .Where(definition =>
                (request.PaymentMethodId != null &&
                 definition.Id == request.PaymentMethodId &&
                 definition.Kind == "payment-method") ||
                (request.PaymentTermId != null &&
                 definition.Id == request.PaymentTermId &&
                 definition.Kind == "payment-term"))
            .ToListAsync(cancellationToken);
        current.PaymentMethodName = definitions
            .SingleOrDefault(definition => definition.Kind == "payment-method")
            ?.Name;
        current.PaymentTermName = definitions
            .SingleOrDefault(definition => definition.Kind == "payment-term")
            ?.Name;
    }

    private static CurrentAccountDto ToDto(CurrentAccount current) =>
        new(
            current.Id,
            current.Code,
            current.Name,
            current.TypeId,
            ToDefinitionDto(current.Type),
            current.CategoryId,
            ToDefinitionDto(current.Category),
            current.ActivityId,
            ToDefinitionDto(current.Activity),
            current.PaymentMethodId,
            ToDefinitionDto(current.PaymentMethod),
            current.PaymentMethodName,
            current.PaymentTermId,
            ToDefinitionDto(current.PaymentTerm),
            current.PaymentTermName,
            current.TaxNumber,
            current.TaxOffice,
            current.Phone1,
            current.Phone2,
            current.FaxNumber,
            current.Email,
            current.Address,
            current.Country,
            current.CountryId,
            current.City,
            current.District,
            current.ResponsibleName,
            current.IsActive,
            current.CreatedAtUtc,
            BankAccounts: current.BankAccounts
                .OrderByDescending(account => account.IsDefault)
                .ThenBy(account => account.Id)
                .Select(account => new CurrentBankAccountDto(
                    account.Id,
                    account.BankDefinitionId,
                    account.BankDefinition.Code,
                    account.BankDefinition.Name,
                    account.BranchName,
                    account.AccountNumber,
                    account.Iban,
                    account.CurrencyCode,
                    account.IsDefault))
                .ToArray());

    private static CurrentDefinitionDto? ToDefinitionDto(CurrentDefinition? definition) =>
        definition is null ? null : new CurrentDefinitionDto(definition.Id, definition.Kind, definition.Code, definition.Name);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record SaveCurrentAccountRequest(
    [property: Required, MaxLength(40)]
    string? Code,
    [property: Required, MaxLength(150)]
    string? Name,
    int? TypeId,
    int? CategoryId,
    int? PaymentMethodId,
    int? PaymentTermId,
    [property: MaxLength(30)]
    string? TaxNumber,
    [property: MaxLength(100)]
    string? TaxOffice,
    [property: MaxLength(40)]
    string? Phone1,
    [property: MaxLength(40)]
    string? Phone2,
    [property: MaxLength(40)]
    string? FaxNumber,
    [property: EmailAddress, MaxLength(254)]
    string? Email,
    [property: MaxLength(500)]
    string? Address,
    [property: MaxLength(100)]
    string? Country,
    int? CountryId,
    [property: MaxLength(100)]
    string? City,
    [property: MaxLength(100)]
    string? District,
    [property: MaxLength(150)]
    string? ResponsibleName,
    bool IsActive,
    int? ActivityId = null,
    IReadOnlyCollection<SaveCurrentBankAccountRequest>? BankAccounts = null);

public sealed record SaveCurrentBankAccountRequest(
    int? Id,
    int? BankDefinitionId,
    [property: MaxLength(150)]
    string? BranchName,
    [property: MaxLength(50)]
    string? AccountNumber,
    [property: MaxLength(34)]
    string? Iban,
    [property: MaxLength(3)]
    string? CurrencyCode,
    bool IsDefault);

public sealed record CurrentDefinitionDto(int Id, string Kind, string Code, string Name);
public sealed record CurrentLookupDto(int Id, string Code, string Name);
public sealed record CurrentBankAccountDto(
    int Id,
    int BankDefinitionId,
    string BankCode,
    string BankName,
    string? BranchName,
    string? AccountNumber,
    string? Iban,
    string? CurrencyCode,
    bool IsDefault);
public sealed record CurrentAccountDto(
    int Id,
    string Code,
    string Name,
    int? TypeId,
    CurrentDefinitionDto? Type,
    int? CategoryId,
    CurrentDefinitionDto? Category,
    int? ActivityId,
    CurrentDefinitionDto? Activity,
    int? PaymentMethodId,
    CurrentDefinitionDto? PaymentMethod,
    string? PaymentMethodName,
    int? PaymentTermId,
    CurrentDefinitionDto? PaymentTerm,
    string? PaymentTermName,
    string? TaxNumber,
    string? TaxOffice,
    string? Phone1,
    string? Phone2,
    string? FaxNumber,
    string? Email,
    string? Address,
    string? Country,
    int? CountryId,
    string? City,
    string? District,
    string? ResponsibleName,
    bool IsActive,
    DateTime CreatedAtUtc,
    string? DefaultImageDataUrl = null,
    IReadOnlyCollection<CurrentBankAccountDto>? BankAccounts = null);

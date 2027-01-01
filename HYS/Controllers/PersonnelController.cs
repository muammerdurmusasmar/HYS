using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/personnel")]
public sealed class PersonnelController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<PersonnelDto>>> GetAll(
        [FromQuery] bool includeInactive = false,
        CancellationToken cancellationToken = default)
    {
        var canReadIdentity = User.HasClaim("permission", "personnel.identity.read");
        var canReadCompensation = User.HasClaim("permission", "personnel.compensation.read");
        var people = await db.Personnel
            .AsNoTracking()
            .Where(person => includeInactive || person.IsActive)
            .OrderBy(person => person.Name)
            .ThenBy(person => person.Id)
            .ToListAsync(cancellationToken);
        var defaultImages = await EntityAttachmentIcons.GetDefaultImagesAsync(
            db,
            "personnel",
            people.Select(person => person.Id).ToArray(),
            cancellationToken);
        return Ok(people.Select(person => ToDto(person, canReadIdentity, canReadCompensation) with
        {
            DefaultImageDataUrl = defaultImages.GetValueOrDefault(person.Id),
        }));
    }

    [HttpPost]
    public async Task<ActionResult<PersonnelDto>> Create(
        [FromBody] SavePersonnelRequest request,
        CancellationToken cancellationToken)
    {
        var error = Validate(request);
        if (error is not null) return BadRequest(new { message = error });
        if (!User.HasClaim("permission", "personnel.identity.update") &&
            (request.PdksNumber is not null || request.NationalId is not null))
            return Forbid();
        if (!User.HasClaim("permission", "personnel.compensation.update") &&
            (request.PayType is not null || request.GrossMonthlySalary is not null || request.GrossDailyPay is not null ||
                request.NetMonthlySalary is not null || request.NetDailyPay is not null))
            return Forbid();
        if (!string.IsNullOrWhiteSpace(request.PdksNumber) &&
            await db.Personnel.AnyAsync(person => person.PdksNumber == request.PdksNumber.Trim(), cancellationToken))
            return Conflict(new { message = "Bu PDKS numarası başka bir personelde kullanılıyor." });

        var person = new Personnel();
        ApplyRequest(person, request, isNew: true);
        person.CreatedAtUtc = DateTime.UtcNow;
        person.UpdatedAtUtc = person.CreatedAtUtc;
        db.Personnel.Add(person);
        await db.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = person.Id }, ToDto(
            person,
            User.HasClaim("permission", "personnel.identity.read"),
            User.HasClaim("permission", "personnel.compensation.read")));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<PersonnelDto>> Update(
        int id,
        [FromBody] SavePersonnelRequest request,
        CancellationToken cancellationToken)
    {
        var person = await db.Personnel.FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (person is null) return NotFound(new { message = "Personel bulunamadı." });
        var error = Validate(request);
        if (error is not null) return BadRequest(new { message = error });
        if (!User.HasClaim("permission", "personnel.identity.update") &&
            (request.PdksNumber is not null || request.NationalId is not null))
            return Forbid();
        if (!User.HasClaim("permission", "personnel.compensation.update") &&
            (request.PayType is not null || request.GrossMonthlySalary is not null || request.GrossDailyPay is not null ||
                request.NetMonthlySalary is not null || request.NetDailyPay is not null))
            return Forbid();
        if (!string.IsNullOrWhiteSpace(request.PdksNumber) &&
            await db.Personnel.AnyAsync(person => person.Id != id && person.PdksNumber == request.PdksNumber.Trim(), cancellationToken))
            return Conflict(new { message = "Bu PDKS numarası başka bir personelde kullanılıyor." });

        ApplyRequest(person, request, isNew: false);
        person.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        return Ok(ToDto(
            person,
            User.HasClaim("permission", "personnel.identity.read"),
            User.HasClaim("permission", "personnel.compensation.read")));
    }

    private void ApplyRequest(Personnel person, SavePersonnelRequest request, bool isNew)
    {
        person.Name = request.Name!.Trim();
        person.WorkStyle = Clean(request.WorkStyle);
        person.Project = Clean(request.Project);
        person.Section = Clean(request.Section);
        person.Department = Clean(request.Department);
        person.GroupName = Clean(request.GroupName);
        person.JobTitle = Clean(request.JobTitle);
        person.WeekOffDays = Clean(request.WeekOffDays);
        person.EmploymentStartDate = DateOnlyUtc(request.EmploymentStartDate);
        person.EmploymentEndDate = DateOnlyUtc(request.EmploymentEndDate);
        person.WeekdayStartTime = request.WeekdayStartTime;
        person.WeekdayEndTime = request.WeekdayEndTime;
        person.SaturdayStartTime = request.SaturdayStartTime;
        person.SaturdayEndTime = request.SaturdayEndTime;
        person.IsActive = request.IsActive;

        if (User.HasClaim("permission", "personnel.identity.update"))
        {
            if (User.HasClaim("permission", "personnel.identity.read") || request.PdksNumber is not null)
                person.PdksNumber = Clean(request.PdksNumber);
            if (User.HasClaim("permission", "personnel.identity.read") || request.NationalId is not null)
                person.NationalId = Clean(request.NationalId);
        }
        else if (isNew)
        {
            person.PdksNumber = null;
            person.NationalId = null;
        }

        if (User.HasClaim("permission", "personnel.compensation.update"))
        {
            if (User.HasClaim("permission", "personnel.compensation.read") || request.PayType is not null)
                person.PayType = Clean(request.PayType);
            if (User.HasClaim("permission", "personnel.compensation.read") || request.GrossMonthlySalary is not null)
                person.GrossMonthlySalary = request.GrossMonthlySalary;
            if (User.HasClaim("permission", "personnel.compensation.read") || request.GrossDailyPay is not null)
                person.GrossDailyPay = request.GrossDailyPay;
            if (User.HasClaim("permission", "personnel.compensation.read") || request.NetMonthlySalary is not null)
                person.NetMonthlySalary = request.NetMonthlySalary;
            if (User.HasClaim("permission", "personnel.compensation.read") || request.NetDailyPay is not null)
                person.NetDailyPay = request.NetDailyPay;
        }
        else if (isNew)
        {
            person.PayType = null;
            person.GrossMonthlySalary = null;
            person.GrossDailyPay = null;
            person.NetMonthlySalary = null;
            person.NetDailyPay = null;
        }
    }

    private static string? Validate(SavePersonnelRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name)) return "Personel adı zorunludur.";
        if (request.Name.Trim().Length > 150) return "Personel adı en fazla 150 karakter olabilir.";
        if (request.NationalId is { Length: > 11 }) return "T.C. kimlik numarası en fazla 11 karakter olabilir.";
        if (request.GrossMonthlySalary < 0 || request.GrossDailyPay < 0 ||
            request.NetMonthlySalary < 0 || request.NetDailyPay < 0)
            return "Ücret bilgileri negatif olamaz.";
        if (request.EmploymentStartDate is not null && request.EmploymentEndDate is not null &&
            request.EmploymentEndDate < request.EmploymentStartDate)
            return "İşten ayrılma tarihi işe giriş tarihinden önce olamaz.";
        return null;
    }

    private static DateTime? DateOnlyUtc(DateTime? date) =>
        date is null ? null : DateTime.SpecifyKind(date.Value.Date, DateTimeKind.Utc);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static PersonnelDto ToDto(Personnel person, bool canReadIdentity, bool canReadCompensation) =>
        new(
            person.Id,
            person.Name,
            canReadIdentity ? person.PdksNumber : null,
            canReadIdentity ? person.NationalId : null,
            person.WorkStyle,
            canReadCompensation ? person.PayType : null,
            person.Project,
            person.Section,
            person.Department,
            person.GroupName,
            person.JobTitle,
            person.WeekOffDays,
            person.EmploymentStartDate,
            person.EmploymentEndDate,
            person.WeekdayStartTime,
            person.WeekdayEndTime,
            person.SaturdayStartTime,
            person.SaturdayEndTime,
            canReadCompensation ? person.GrossMonthlySalary : null,
            canReadCompensation ? person.GrossDailyPay : null,
            canReadCompensation ? person.NetMonthlySalary : null,
            canReadCompensation ? person.NetDailyPay : null,
            person.IsActive);
}

public sealed record SavePersonnelRequest(
    string? Name,
    string? PdksNumber,
    string? NationalId,
    string? WorkStyle,
    string? PayType,
    string? Project,
    string? Section,
    string? Department,
    string? GroupName,
    string? JobTitle,
    string? WeekOffDays,
    DateTime? EmploymentStartDate,
    DateTime? EmploymentEndDate,
    TimeSpan? WeekdayStartTime,
    TimeSpan? WeekdayEndTime,
    TimeSpan? SaturdayStartTime,
    TimeSpan? SaturdayEndTime,
    decimal? GrossMonthlySalary,
    decimal? GrossDailyPay,
    decimal? NetMonthlySalary,
    decimal? NetDailyPay,
    bool IsActive = true);

public sealed record PersonnelDto(
    int Id,
    string Name,
    string? PdksNumber,
    string? NationalId,
    string? WorkStyle,
    string? PayType,
    string? Project,
    string? Section,
    string? Department,
    string? GroupName,
    string? JobTitle,
    string? WeekOffDays,
    DateTime? EmploymentStartDate,
    DateTime? EmploymentEndDate,
    TimeSpan? WeekdayStartTime,
    TimeSpan? WeekdayEndTime,
    TimeSpan? SaturdayStartTime,
    TimeSpan? SaturdayEndTime,
    decimal? GrossMonthlySalary,
    decimal? GrossDailyPay,
    decimal? NetMonthlySalary,
    decimal? NetDailyPay,
    bool IsActive,
    string? DefaultImageDataUrl = null);

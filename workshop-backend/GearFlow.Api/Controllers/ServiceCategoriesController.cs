using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GearFlow.Api.Models;

namespace GearFlow.Api.Controllers;

[Route("api/[controller]")]
[ApiController]
public class ServiceCategoriesController(GearFlowDbContext context) : ControllerBase
{
    // GET: api/ServiceCategories (publiczny dla Hero i formularza rezerwacji)
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<IEnumerable<ServiceCategoryDto>>> GetServiceCategories([FromQuery] bool includeInactive = false)
    {
        var query = context.ServiceCategories.AsNoTracking();

        if (!includeInactive)
        {
            query = query.Where(c => c.IsActive);
        }

        var result = await query
            .OrderBy(c => c.Id)
            .Select(c => new ServiceCategoryDto(c.Id, c.Slug, c.Name, c.Description, c.IsActive))
            .ToListAsync();

        return Ok(result);
    }

    // GET: api/ServiceCategories/5
    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<ActionResult<ServiceCategoryDto>> GetServiceCategory(int id)
    {
        var category = await context.ServiceCategories
            .AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new ServiceCategoryDto(c.Id, c.Slug, c.Name, c.Description, c.IsActive))
            .FirstOrDefaultAsync();

        return category is null ? NotFound() : Ok(category);
    }

    // POST: api/ServiceCategories
    [HttpPost]
    [Authorize(Roles = "Admin,Advisor")]
    public async Task<ActionResult<ServiceCategoryDto>> PostServiceCategory(UpsertServiceCategoryDto dto)
    {
        var slugExists = await context.ServiceCategories.AnyAsync(c => c.Slug == dto.Slug);
        if (slugExists)
        {
            return Conflict(new { message = $"Kategoria ze slugiem '{dto.Slug}' już istnieje." });
        }

        var category = new ServiceCategory
        {
            Slug = dto.Slug.Trim().ToLowerInvariant(),
            Name = dto.Name.Trim(),
            Description = dto.Description?.Trim(),
            IsActive = dto.IsActive
        };

        context.ServiceCategories.Add(category);
        await context.SaveChangesAsync();

        var responseDto = new ServiceCategoryDto(category.Id, category.Slug, category.Name, category.Description, category.IsActive);
        return CreatedAtAction(nameof(GetServiceCategory), new { id = category.Id }, responseDto);
    }

    // PUT: api/ServiceCategories/5
    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin,Advisor")]
    public async Task<IActionResult> PutServiceCategory(int id, UpsertServiceCategoryDto dto)
    {
        var category = await context.ServiceCategories.FindAsync(id);
        if (category is null)
        {
            return NotFound();
        }

        var slugTaken = await context.ServiceCategories.AnyAsync(c => c.Slug == dto.Slug && c.Id != id);
        if (slugTaken)
        {
            return Conflict(new { message = $"Kategoria ze slugiem '{dto.Slug}' już istnieje." });
        }

        category.Slug = dto.Slug.Trim().ToLowerInvariant();
        category.Name = dto.Name.Trim();
        category.Description = dto.Description?.Trim();
        category.IsActive = dto.IsActive;

        await context.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/ServiceCategories/5 (soft-delete przez IsActive = false)
    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin,Advisor")]
    public async Task<IActionResult> DeleteServiceCategory(int id)
    {
        var category = await context.ServiceCategories.FindAsync(id);
        if (category is null)
        {
            return NotFound();
        }

        category.IsActive = false;
        await context.SaveChangesAsync();

        return NoContent();
    }
}

public record ServiceCategoryDto(
    int Id,
    string Slug,
    string Name,
    string? Description,
    bool IsActive
);

public record UpsertServiceCategoryDto(
    string Slug,
    string Name,
    string? Description,
    bool IsActive = true
);
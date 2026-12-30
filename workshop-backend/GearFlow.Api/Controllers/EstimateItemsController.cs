using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GearFlow.Api.Models;

[Route("api/[controller]")]
[ApiController]
[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,Advisor,Mechanic")]
public class EstimateItemsController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    public EstimateItemsController(GearFlowDbContext context)
    {
        _context = context;
    }

    // GET: api/EstimateItem
    [HttpGet]
    public async Task<ActionResult<IEnumerable<EstimateItem>>> GetEstimateItem()
    {
        return await _context.EstimateItems.ToListAsync();
    }

    // GET: api/EstimateItem/5
    [HttpGet("{id}")]
    public async Task<ActionResult<EstimateItem>> GetEstimateItem(int id)
    {
        var estimateitem = await _context.EstimateItems.FindAsync(id);

        if (estimateitem == null)
        {
            return NotFound();
        }

        return estimateitem;
    }

    // PUT: api/EstimateItem/5
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPut("{id}")]
    public async Task<IActionResult> PutEstimateItem(int? id, EstimateItem estimateitem)
    {
        if (id != estimateitem.Id)
        {
            return BadRequest();
        }

        _context.Entry(estimateitem).State = EntityState.Modified;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!EstimateItemExists(id))
            {
                return NotFound();
            }
            else
            {
                throw;
            }
        }

        return NoContent();
    }

    // POST: api/EstimateItem
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPost]
    public async Task<ActionResult<EstimateItem>> PostEstimateItem(EstimateItem estimateitem)
    {
        _context.EstimateItems.Add(estimateitem);
        await _context.SaveChangesAsync();

        return CreatedAtAction("GetEstimateItem", new { id = estimateitem.Id }, estimateitem);
    }

    // DELETE: api/EstimateItem/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteEstimateItem(int? id)
    {
        var estimateitem = await _context.EstimateItems.FindAsync(id);
        if (estimateitem == null)
        {
            return NotFound();
        }

        _context.EstimateItems.Remove(estimateitem);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private bool EstimateItemExists(int? id)
    {
        return _context.EstimateItems.Any(e => e.Id == id);
    }
}

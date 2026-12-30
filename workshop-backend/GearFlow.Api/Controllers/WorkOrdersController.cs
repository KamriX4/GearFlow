using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GearFlow.Api.Models;

[Route("api/[controller]")]
[ApiController]
[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,Advisor,Mechanic")]
public class WorkOrdersController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    public WorkOrdersController(GearFlowDbContext context)
    {
        _context = context;
    }

    // GET: api/WorkOrder
    [HttpGet]
    public async Task<ActionResult<IEnumerable<WorkOrder>>> GetWorkOrder()
    {
        return await _context.WorkOrders.ToListAsync();
    }

    // GET: api/WorkOrder/5
    [HttpGet("{id}")]
    public async Task<ActionResult<WorkOrder>> GetWorkOrder(int id)
    {
        var workorder = await _context.WorkOrders.FindAsync(id);

        if (workorder == null)
        {
            return NotFound();
        }

        return workorder;
    }

    // PUT: api/WorkOrder/5
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPut("{id}")]
    public async Task<IActionResult> PutWorkOrder(int? id, WorkOrder workorder)
    {
        if (id != workorder.Id)
        {
            return BadRequest();
        }

        _context.Entry(workorder).State = EntityState.Modified;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!WorkOrderExists(id))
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

    // POST: api/WorkOrders
    [HttpPost]
    public async Task<ActionResult<WorkOrder>> PostWorkOrder(WorkOrder workOrder)
    {
        var currentYear = DateTime.UtcNow.Year;
        var prefix = $"ZL/{currentYear}/";

        // Pobierz ostatni numer zlecenia z bieżącego roku
        var lastOrder = await _context.WorkOrders
            .Where(w => w.OrderNumber.StartsWith(prefix))
            .OrderByDescending(w => w.Id)
            .FirstOrDefaultAsync();

        int nextNumber = 1;
        if (lastOrder != null)
        {
            var parts = lastOrder.OrderNumber.Split('/');
            if (parts.Length == 3 && int.TryParse(parts[2], out int lastSeq))
            {
                nextNumber = lastSeq + 1;
            }
        }

        workOrder.OrderNumber = $"{prefix}{nextNumber:D3}"; // np. ZL/2026/001
        workOrder.PublicTrackingToken = Guid.NewGuid();
        workOrder.CreatedAt = DateTime.UtcNow;

        if (string.IsNullOrWhiteSpace(workOrder.Status))
            workOrder.Status = "Received";

        if (string.IsNullOrWhiteSpace(workOrder.EstimateStatus))
            workOrder.EstimateStatus = "Draft";

        _context.WorkOrders.Add(workOrder);
        await _context.SaveChangesAsync();

        return CreatedAtAction("GetWorkOrder", new { id = workOrder.Id }, workOrder);
    }

    // DELETE: api/WorkOrder/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteWorkOrder(int? id)
    {
        var workorder = await _context.WorkOrders.FindAsync(id);
        if (workorder == null)
        {
            return NotFound();
        }

        _context.WorkOrders.Remove(workorder);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private bool WorkOrderExists(int? id)
    {
        return _context.WorkOrders.Any(e => e.Id == id);
    }
}

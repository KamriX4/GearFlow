using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GearFlow.Api.Models;

[Route("api/[controller]")]
[ApiController]
[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,Advisor,Mechanic")]
public class OrderCommentsController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    public OrderCommentsController(GearFlowDbContext context)
    {
        _context = context;
    }

    // GET: api/OrderComment
    [HttpGet]
    public async Task<ActionResult<IEnumerable<OrderComment>>> GetOrderComment()
    {
        return await _context.OrderComments.ToListAsync();
    }

    // GET: api/OrderComment/5
    [HttpGet("{id}")]
    public async Task<ActionResult<OrderComment>> GetOrderComment(int id)
    {
        var ordercomment = await _context.OrderComments.FindAsync(id);

        if (ordercomment == null)
        {
            return NotFound();
        }

        return ordercomment;
    }

    // PUT: api/OrderComment/5
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPut("{id}")]
    public async Task<IActionResult> PutOrderComment(int? id, OrderComment ordercomment)
    {
        if (id != ordercomment.Id)
        {
            return BadRequest();
        }

        _context.Entry(ordercomment).State = EntityState.Modified;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!OrderCommentExists(id))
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

    // POST: api/OrderComment
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPost]
    public async Task<ActionResult<OrderComment>> PostOrderComment(OrderComment ordercomment)
    {
        _context.OrderComments.Add(ordercomment);
        await _context.SaveChangesAsync();

        return CreatedAtAction("GetOrderComment", new { id = ordercomment.Id }, ordercomment);
    }

    // DELETE: api/OrderComment/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteOrderComment(int? id)
    {
        var ordercomment = await _context.OrderComments.FindAsync(id);
        if (ordercomment == null)
        {
            return NotFound();
        }

        _context.OrderComments.Remove(ordercomment);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private bool OrderCommentExists(int? id)
    {
        return _context.OrderComments.Any(e => e.Id == id);
    }
}

using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GearFlow.Api.Models;

[Route("api/[controller]")]
[ApiController]
[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,Advisor,Mechanic")]
public class NotificationLogsController : ControllerBase
{
    private readonly GearFlowDbContext _context;
    public NotificationLogsController(GearFlowDbContext context)
    {
        _context = context;
    }

    // GET: api/NotificationLog
    [HttpGet]
    public async Task<ActionResult<IEnumerable<NotificationLog>>> GetNotificationLog()
    {
        return await _context.NotificationLogs.ToListAsync();
    }

    // GET: api/NotificationLog/5
    [HttpGet("{id}")]
    public async Task<ActionResult<NotificationLog>> GetNotificationLog(int id)
    {
        var notificationlog = await _context.NotificationLogs.FindAsync(id);

        if (notificationlog == null)
        {
            return NotFound();
        }

        return notificationlog;
    }

    // PUT: api/NotificationLog/5
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPut("{id}")]
    public async Task<IActionResult> PutNotificationLog(int? id, NotificationLog notificationlog)
    {
        if (id != notificationlog.Id)
        {
            return BadRequest();
        }

        _context.Entry(notificationlog).State = EntityState.Modified;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!NotificationLogExists(id))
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

    // POST: api/NotificationLog
    // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
    [HttpPost]
    public async Task<ActionResult<NotificationLog>> PostNotificationLog(NotificationLog notificationlog)
    {
        _context.NotificationLogs.Add(notificationlog);
        await _context.SaveChangesAsync();

        return CreatedAtAction("GetNotificationLog", new { id = notificationlog.Id }, notificationlog);
    }

    // DELETE: api/NotificationLog/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteNotificationLog(int? id)
    {
        var notificationlog = await _context.NotificationLogs.FindAsync(id);
        if (notificationlog == null)
        {
            return NotFound();
        }

        _context.NotificationLogs.Remove(notificationlog);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private bool NotificationLogExists(int? id)
    {
        return _context.NotificationLogs.Any(e => e.Id == id);
    }
}

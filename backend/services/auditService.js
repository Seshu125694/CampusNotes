const db = require('../config/db');

async function logAudit({
  actorEmail = 'anonymous',
  actorRole = 'guest',
  action,
  targetType = null,
  targetId = null,
  details = '',
  ipAddress = '127.0.0.1',
}) {
  try {
    await db.execute(
      `INSERT INTO audit_logs (actor_email, actor_role, action, target_type, target_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [actorEmail, actorRole, action, targetType, targetId, details, ipAddress]
    );
  } catch {
    // Audit logging should never crash application flow
  }
}

module.exports = { logAudit };

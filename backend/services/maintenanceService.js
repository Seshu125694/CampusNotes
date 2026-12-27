const db = require('../config/db');
const { logAudit } = require('./auditService');

const DEFAULT_INTERVAL_DAYS = 7;
const CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check every 1 hour
let schedulerTimer = null;

async function getSetting(key, fallback = '') {
  const row = await db.queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [key]);
  return row ? row.setting_value : fallback;
}

async function setSetting(key, value) {
  const strVal = String(value ?? '');
  const existing = await db.queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [key]);
  if (existing) {
    await db.execute(
      'UPDATE site_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?',
      [strVal, key]
    );
  } else {
    await db.execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [key, strVal]);
  }
}

async function getAutoMaintenanceStatus() {
  const enabledRaw = await getSetting('auto_maintenance_enabled', '1');
  const intervalRaw = await getSetting('auto_maintenance_interval_days', String(DEFAULT_INTERVAL_DAYS));
  const lastRun = await getSetting('auto_maintenance_last_run', '');
  const nextRun = await getSetting('auto_maintenance_next_run', '');
  const lastSummary = await getSetting('auto_maintenance_last_summary', 'Not run yet');
  const intervalDays = Math.max(1, Math.min(90, Number(intervalRaw) || DEFAULT_INTERVAL_DAYS));

  let resolvedNextRun = nextRun;
  if (!resolvedNextRun) {
    const baseMs = lastRun ? Date.parse(lastRun) : Date.now();
    resolvedNextRun = new Date(baseMs + intervalDays * 24 * 60 * 60 * 1000).toISOString();
    await setSetting('auto_maintenance_next_run', resolvedNextRun);
  }

  return {
    enabled: enabledRaw !== '0',
    intervalDays,
    lastRun: lastRun || null,
    nextRun: resolvedNextRun,
    lastSummary,
  };
}

async function updateAutoMaintenanceConfig({ enabled, intervalDays }) {
  const days = Math.max(1, Math.min(90, Number(intervalDays) || DEFAULT_INTERVAL_DAYS));
  await setSetting('auto_maintenance_enabled', enabled ? '1' : '0');
  await setSetting('auto_maintenance_interval_days', String(days));

  const lastRun = await getSetting('auto_maintenance_last_run', '');
  const baseMs = lastRun ? Date.parse(lastRun) : Date.now();
  const nextRun = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
  await setSetting('auto_maintenance_next_run', nextRun);

  return getAutoMaintenanceStatus();
}

async function runAutoMaintenanceNow({ actorEmail = 'auto-scheduler', actorRole = 'system', ipAddress = '' } = {}) {
  const nowMs = Date.now();
  const statusBefore = await getAutoMaintenanceStatus();
  const staleCutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;

  // 1. Clean expired or already-used password reset codes
  const resetsCleaned = await db.execute(
    'DELETE FROM password_resets WHERE used = 1 OR expires_at < ?',
    [nowMs]
  );

  // 2. Lift any expired 24-hour student account blocks
  const blocksLifted = await db.execute(
    'UPDATE account_standing SET blocked_until = NULL, updated_at = CURRENT_TIMESTAMP WHERE blocked_until IS NOT NULL AND blocked_until <= ?',
    [nowMs]
  );

  // 3. Expire abandoned unpaid Razorpay orders older than 24 hours (safe for active checkouts)
  let staleOrders = { affectedRows: 0 };
  try {
    const client = db.getClientType();
    if (client === 'postgres') {
      staleOrders = await db.execute(
        "UPDATE payment_orders SET status = 'expired', updated_at = CURRENT_TIMESTAMP WHERE status = 'created' AND created_at < (CURRENT_TIMESTAMP - INTERVAL '24 hours')"
      );
    } else if (client === 'mysql') {
      staleOrders = await db.execute(
        "UPDATE payment_orders SET status = 'expired', updated_at = CURRENT_TIMESTAMP WHERE status = 'created' AND created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)"
      );
    } else {
      staleOrders = await db.execute(
        "UPDATE payment_orders SET status = 'expired', updated_at = CURRENT_TIMESTAMP WHERE status = 'created' AND created_at < datetime('now', '-1 day')"
      );
    }
  } catch {
    staleOrders = { affectedRows: 0 };
  }

  // 4. Trim very old audit logs beyond 5,000 entries to keep database fast
  let auditTrimmed = 0;
  try {
    const countRow = await db.queryOne('SELECT COUNT(*) AS cnt FROM audit_logs');
    const totalLogs = Number(countRow?.cnt || 0);
    if (totalLogs > 5000) {
      const trimRes = await db.execute(
        'DELETE FROM audit_logs WHERE id IN (SELECT id FROM audit_logs ORDER BY id ASC LIMIT ?)',
        [totalLogs - 5000]
      );
      auditTrimmed = trimRes.affectedRows;
    }
  } catch {
    // Non-fatal
  }

  // 5. Database optimization
  try {
    if (db.getClientType() === 'postgres') {
      await db.query('ANALYZE');
    } else if (db.getClientType() === 'sqlite') {
      await db.query('PRAGMA optimize');
    }
  } catch {
    // Non-fatal
  }

  const nowIso = new Date(nowMs).toISOString();
  const nextIso = new Date(nowMs + statusBefore.intervalDays * 24 * 60 * 60 * 1000).toISOString();
  const summary = `Cleaned ${resetsCleaned.affectedRows} reset codes, lifted ${blocksLifted.affectedRows} expired blocks, updated ${staleOrders.affectedRows} stale orders, trimmed ${auditTrimmed} logs (${new Date(staleCutoffMs).toISOString().slice(0, 10)} cutoff).`;

  await setSetting('auto_maintenance_last_run', nowIso);
  await setSetting('auto_maintenance_next_run', nextIso);
  await setSetting('auto_maintenance_last_summary', summary);

  await logAudit({
    actorEmail,
    actorRole,
    action: 'AUTO_MAINTENANCE_RUN',
    targetType: 'system',
    details: summary,
    ipAddress,
  });

  return getAutoMaintenanceStatus();
}

async function checkAndRunDueMaintenance() {
  try {
    const status = await getAutoMaintenanceStatus();
    if (!status.enabled) return null;
    const nextMs = status.nextRun ? Date.parse(status.nextRun) : 0;
    if (!status.lastRun || (nextMs && Date.now() >= nextMs)) {
      return await runAutoMaintenanceNow({ actorEmail: 'auto-scheduler-7d', actorRole: 'system' });
    }
    return null;
  } catch (err) {
    console.error('Auto-maintenance check warning:', err.message);
    return null;
  }
}

function startAutoMaintenanceScheduler() {
  if (schedulerTimer) return;
  // Run initial check shortly after boot (non-blocking)
  const bootTimer = setTimeout(() => {
    checkAndRunDueMaintenance().catch(() => {});
  }, 5000);
  if (typeof bootTimer.unref === 'function') bootTimer.unref();

  schedulerTimer = setInterval(() => {
    checkAndRunDueMaintenance().catch(() => {});
  }, CHECK_INTERVAL_MS);
  if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();
}

module.exports = {
  getAutoMaintenanceStatus,
  updateAutoMaintenanceConfig,
  runAutoMaintenanceNow,
  checkAndRunDueMaintenance,
  startAutoMaintenanceScheduler,
};

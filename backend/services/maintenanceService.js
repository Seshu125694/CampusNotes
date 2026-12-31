const db = require('../config/db');
const { logAudit } = require('./auditService');

const DEFAULT_START_DAY = 1;
const DEFAULT_END_DAY = 4;
const DEFAULT_DURATION_MINUTES = 20;
const CHECK_INTERVAL_MS = 60 * 1000 * 5; // Check every 5 minutes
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

function computeNextMonthlyWindow(nowDate, startDay = DEFAULT_START_DAY, endDay = DEFAULT_END_DAY) {
  const year = nowDate.getUTCFullYear();
  const month = nowDate.getUTCMonth();
  const day = nowDate.getUTCDate();

  // If currently before the end of this month's 1-4 window (02:00 UTC)
  if (day < startDay) {
    return new Date(Date.UTC(year, month, startDay, 2, 0, 0));
  }
  if (day <= endDay) {
    const todaySlot = new Date(Date.UTC(year, month, day, 2, 0, 0));
    if (nowDate.getTime() < todaySlot.getTime() + DEFAULT_DURATION_MINUTES * 60 * 1000) {
      return todaySlot;
    }
    if (day < endDay) {
      return new Date(Date.UTC(year, month, day + 1, 2, 0, 0));
    }
  }
  // Next month day 1 at 02:00 UTC
  return new Date(Date.UTC(year, month + 1, startDay, 2, 0, 0));
}

function isWithinMonthlyWindow(nowDate, startDay = DEFAULT_START_DAY, endDay = DEFAULT_END_DAY, durationMinutes = DEFAULT_DURATION_MINUTES) {
  const day = nowDate.getUTCDate();
  if (day < startDay || day > endDay) return false;
  const startMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), day, 2, 0, 0);
  const endMs = startMs + durationMinutes * 60 * 1000;
  return nowDate.getTime() >= startMs && nowDate.getTime() <= endMs;
}

async function getAutoMaintenanceStatus() {
  const enabledRaw = await getSetting('auto_maintenance_enabled', '1');
  const startDayRaw = await getSetting('auto_maintenance_start_day', String(DEFAULT_START_DAY));
  const endDayRaw = await getSetting('auto_maintenance_end_day', String(DEFAULT_END_DAY));
  const durationRaw = await getSetting('auto_maintenance_duration_minutes', String(DEFAULT_DURATION_MINUTES));
  const lastRun = await getSetting('auto_maintenance_last_run', '');
  const lastSummary = await getSetting('auto_maintenance_last_summary', 'Not run yet');
  const testingUntilRaw = await getSetting('maintenance_testing_unlocked_until', '0');

  const windowStartDay = Math.max(1, Math.min(28, Number(startDayRaw) || DEFAULT_START_DAY));
  const windowEndDay = Math.max(windowStartDay, Math.min(28, Number(endDayRaw) || DEFAULT_END_DAY));
  const durationMinutes = Math.max(5, Math.min(60, Number(durationRaw) || DEFAULT_DURATION_MINUTES));
  const testingUnlockedUntil = testingUntilRaw ? Number(testingUntilRaw) : 0;
  const testingActive = testingUnlockedUntil > Date.now();
  const testingRemainingMinutes = testingActive
    ? Math.max(1, Math.ceil((testingUnlockedUntil - Date.now()) / 60000))
    : 0;

  const nowDate = new Date();
  const nextRunDate = computeNextMonthlyWindow(nowDate, windowStartDay, windowEndDay);
  const inWindowNow = isWithinMonthlyWindow(nowDate, windowStartDay, windowEndDay, durationMinutes);

  return {
    enabled: enabledRaw !== '0',
    scheduleType: 'monthly_window',
    windowStartDay,
    windowEndDay,
    durationMinutes,
    scheduleLabel: `Monthly ${windowStartDay}–${windowEndDay} (${durationMinutes} min)`,
    inWindowNow,
    testingActive,
    testingUnlockedUntil: testingActive ? testingUnlockedUntil : null,
    testingRemainingMinutes,
    lastRun: lastRun || null,
    nextRun: nextRunDate.toISOString(),
    lastSummary,
  };
}

async function unlockMaintenanceTestingWindow({ minutes = 60, actorEmail = 'admin', actorRole = 'admin', ipAddress = '' } = {}) {
  const durationMin = Math.max(5, Math.min(120, Number(minutes) || 60));
  const untilMs = Date.now() + durationMin * 60 * 1000;
  await setSetting('maintenance_testing_unlocked_until', String(untilMs));
  await setSetting('maintenance_mode', '0');
  await logAudit({
    actorEmail,
    actorRole,
    action: 'MAINTENANCE_TESTING_UNLOCKED',
    targetType: 'system',
    details: `Unlocked server maintenance for ${durationMin} minutes of full-site testing`,
    ipAddress,
  });
  return getAutoMaintenanceStatus();
}

async function updateAutoMaintenanceConfig({ enabled, windowStartDay, windowEndDay, durationMinutes }) {
  const start = Math.max(1, Math.min(28, Number(windowStartDay) || DEFAULT_START_DAY));
  const end = Math.max(start, Math.min(28, Number(windowEndDay) || DEFAULT_END_DAY));
  const duration = Math.max(5, Math.min(60, Number(durationMinutes) || DEFAULT_DURATION_MINUTES));

  await setSetting('auto_maintenance_enabled', enabled ? '1' : '0');
  await setSetting('auto_maintenance_start_day', String(start));
  await setSetting('auto_maintenance_end_day', String(end));
  await setSetting('auto_maintenance_duration_minutes', String(duration));

  return getAutoMaintenanceStatus();
}

async function runAutoMaintenanceNow({ actorEmail = 'auto-scheduler', actorRole = 'system', ipAddress = '' } = {}) {
  const nowMs = Date.now();
  const statusBefore = await getAutoMaintenanceStatus();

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
  const summary = `[${statusBefore.scheduleLabel}] Cleaned ${resetsCleaned.affectedRows} reset codes, lifted ${blocksLifted.affectedRows} expired blocks, expired ${staleOrders.affectedRows} stale orders, trimmed ${auditTrimmed} logs.`;

  await setSetting('auto_maintenance_last_run', nowIso);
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
    if (!status.enabled || !status.inWindowNow) return null;

    // Run at most once per month-day window inside the 20-minute slot
    const todayKey = new Date().toISOString().slice(0, 10);
    if (status.lastRun && status.lastRun.slice(0, 10) === todayKey) {
      return null;
    }
    return await runAutoMaintenanceNow({ actorEmail: 'auto-scheduler-monthly', actorRole: 'system' });
  } catch (err) {
    console.error('Auto-maintenance check warning:', err.message);
    return null;
  }
}

function startAutoMaintenanceScheduler() {
  if (schedulerTimer) return;
  const bootTimer = setTimeout(() => {
    checkAndRunDueMaintenance().catch(() => {});
  }, 5000);
  if (typeof bootTimer.unref === 'function') bootTimer.unref();

  schedulerTimer = setInterval(() => {
    checkAndRunDueMaintenance().catch(() => {});
  }, CHECK_INTERVAL_MS);
  if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();
}

async function getDatabaseIntegrityReport() {
  const safeCount = async (sql, params = []) => {
    try {
      const row = await db.queryOne(sql, params);
      return Number(row?.cnt ?? row?.count ?? 0);
    } catch {
      return 0;
    }
  };

  const [
    students,
    admins,
    notes,
    paymentOrders,
    subscriptions,
    dupStudentEmails,
    dupRollNumbers,
    dupAdminEmails,
    dupNoteHashes,
  ] = await Promise.all([
    safeCount('SELECT COUNT(*) AS cnt FROM students'),
    safeCount('SELECT COUNT(*) AS cnt FROM admins'),
    safeCount('SELECT COUNT(*) AS cnt FROM notes'),
    safeCount('SELECT COUNT(*) AS cnt FROM payment_orders'),
    safeCount('SELECT COUNT(*) AS cnt FROM user_subscriptions'),
    safeCount(
      'SELECT COUNT(*) AS cnt FROM (SELECT LOWER(TRIM(email)) AS k FROM students GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1) t'
    ),
    safeCount(
      "SELECT COUNT(*) AS cnt FROM (SELECT UPPER(TRIM(roll_number)) AS k FROM students WHERE roll_number IS NOT NULL AND TRIM(roll_number) <> '' GROUP BY UPPER(TRIM(roll_number)) HAVING COUNT(*) > 1) t"
    ),
    safeCount(
      'SELECT COUNT(*) AS cnt FROM (SELECT LOWER(TRIM(email)) AS k FROM admins GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1) t'
    ),
    safeCount(
      "SELECT COUNT(*) AS cnt FROM (SELECT file_hash AS k FROM notes WHERE file_hash IS NOT NULL AND TRIM(file_hash) <> '' GROUP BY file_hash HAVING COUNT(*) > 1) t"
    ),
  ]);

  const totalDuplicates = dupStudentEmails + dupRollNumbers + dupAdminEmails + dupNoteHashes;

  return {
    database: db.getDatabaseInfo(),
    counts: { students, admins, notes, paymentOrders, subscriptions },
    duplicates: {
      studentEmails: dupStudentEmails,
      rollNumbers: dupRollNumbers,
      adminEmails: dupAdminEmails,
      noteHashes: dupNoteHashes,
      total: totalDuplicates,
    },
    healthy: totalDuplicates === 0,
    checkedAt: new Date().toISOString(),
  };
}

async function cleanupDuplicateIdentities({ actorEmail = 'admin', actorRole = 'admin', ipAddress = '' } = {}) {
  let removedStudents = 0;
  let removedAdmins = 0;
  let removedNotes = 0;
  let clearedRolls = 0;

  // 1. Deduplicate students by case-insensitive email (keep lowest/oldest id)
  const dupEmails = await db.query(
    'SELECT LOWER(TRIM(email)) AS norm_email FROM students GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1'
  );
  for (const grp of dupEmails) {
    const rows = await db.query(
      'SELECT id FROM students WHERE LOWER(TRIM(email)) = ? ORDER BY id ASC',
      [grp.norm_email]
    );
    const keepId = rows[0]?.id;
    for (const dup of rows.slice(1)) {
      // Re-assign owned notes/downloads/payments to the canonical student before deleting
      await db.execute('UPDATE notes SET student_id = ? WHERE student_id = ?', [keepId, dup.id]).catch(() => {});
      await db.execute('UPDATE downloads SET student_id = ? WHERE student_id = ?', [keepId, dup.id]).catch(() => {});
      await db.execute('UPDATE payment_orders SET user_id = ? WHERE user_id = ? AND user_role = ?', [
        keepId,
        dup.id,
        'student',
      ]).catch(() => {});
      await db.execute('DELETE FROM students WHERE id = ?', [dup.id]);
      removedStudents += 1;
    }
  }

  // 2. Deduplicate duplicate non-empty roll numbers (keep oldest student's roll number, clear duplicate)
  const dupRolls = await db.query(
    "SELECT UPPER(TRIM(roll_number)) AS norm_roll FROM students WHERE roll_number IS NOT NULL AND TRIM(roll_number) <> '' GROUP BY UPPER(TRIM(roll_number)) HAVING COUNT(*) > 1"
  );
  for (const grp of dupRolls) {
    const rows = await db.query(
      'SELECT id FROM students WHERE UPPER(TRIM(roll_number)) = ? ORDER BY id ASC',
      [grp.norm_roll]
    );
    for (const dup of rows.slice(1)) {
      await db.execute('UPDATE students SET roll_number = NULL WHERE id = ?', [dup.id]);
      clearedRolls += 1;
    }
  }

  // 3. Deduplicate admins by case-insensitive email (keep oldest id)
  const dupAdmins = await db.query(
    'SELECT LOWER(TRIM(email)) AS norm_email FROM admins GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1'
  );
  for (const grp of dupAdmins) {
    const rows = await db.query(
      'SELECT id FROM admins WHERE LOWER(TRIM(email)) = ? ORDER BY id ASC',
      [grp.norm_email]
    );
    for (const dup of rows.slice(1)) {
      await db.execute('DELETE FROM admins WHERE id = ?', [dup.id]);
      removedAdmins += 1;
    }
  }

  // 4. Deduplicate notes sharing identical SHA-256 file_hash (keep oldest id)
  const dupHashes = await db.query(
    "SELECT file_hash FROM notes WHERE file_hash IS NOT NULL AND TRIM(file_hash) <> '' GROUP BY file_hash HAVING COUNT(*) > 1"
  );
  for (const grp of dupHashes) {
    const rows = await db.query(
      'SELECT id FROM notes WHERE file_hash = ? ORDER BY id ASC',
      [grp.file_hash]
    );
    for (const dup of rows.slice(1)) {
      await db.execute('DELETE FROM notes WHERE id = ?', [dup.id]);
      removedNotes += 1;
    }
  }

  // 5. Normalize stored email casing & optimize DB storage
  await db.execute('UPDATE students SET email = LOWER(TRIM(email)) WHERE email <> LOWER(TRIM(email))').catch(() => {});
  await db.execute('UPDATE admins SET email = LOWER(TRIM(email)) WHERE email <> LOWER(TRIM(email))').catch(() => {});

  try {
    if (db.getClientType() === 'postgres') {
      await db.query('ANALYZE');
    } else if (db.getClientType() === 'sqlite') {
      await db.query('PRAGMA optimize');
    }
  } catch {
    // Non-fatal
  }

  const summary = `Removed ${removedStudents} dup students, ${removedAdmins} dup admins, ${removedNotes} dup notes; cleared ${clearedRolls} dup roll numbers.`;
  await logAudit({
    actorEmail,
    actorRole,
    action: 'DATABASE_DEDUP_CLEANUP',
    targetType: 'database',
    details: summary,
    ipAddress,
  });

  const report = await getDatabaseIntegrityReport();
  return {
    summary,
    removed: { students: removedStudents, admins: removedAdmins, notes: removedNotes, clearedRolls },
    report,
  };
}

module.exports = {
  getAutoMaintenanceStatus,
  updateAutoMaintenanceConfig,
  unlockMaintenanceTestingWindow,
  runAutoMaintenanceNow,
  checkAndRunDueMaintenance,
  startAutoMaintenanceScheduler,
  getDatabaseIntegrityReport,
  cleanupDuplicateIdentities,
};

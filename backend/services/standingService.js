const db = require('../config/db');
const { logAudit } = require('./auditService');

const WARNING_BLOCK_THRESHOLD = 7; // More than 7 warnings (> 7) triggers 24h auto-block
const BLOCK_DURATION_MS = 24 * 60 * 60 * 1000;

function computeTier(netScore) {
  if (netScore >= 250) return 'Platinum';
  if (netScore >= 120) return 'Gold';
  if (netScore >= 50) return 'Silver';
  if (netScore >= 10) return 'Bronze';
  return 'Starter';
}

function formatRemaining(ms) {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

async function ensureStandingRow(studentId) {
  let row = await db.queryOne('SELECT * FROM account_standing WHERE student_id = ?', [studentId]);
  if (!row) {
    await db.execute(
      `INSERT INTO account_standing (student_id, reward_points, penalty_points, warnings_count, maintenance_mode)
       VALUES (?, 0, 0, 0, 0)`,
      [studentId]
    );
    row = await db.queryOne('SELECT * FROM account_standing WHERE student_id = ?', [studentId]);
  }

  // Auto-lift expired 24-hour block
  if (row?.blocked_until && Number(row.blocked_until) <= Date.now()) {
    await db.execute(
      `UPDATE account_standing SET blocked_until = NULL, updated_at = CURRENT_TIMESTAMP WHERE student_id = ?`,
      [studentId]
    );
    row.blocked_until = null;
  }

  return row;
}

async function checkStudentBlock(studentId) {
  const row = await ensureStandingRow(studentId);
  const blockedUntil = row?.blocked_until ? Number(row.blocked_until) : null;
  if (blockedUntil && blockedUntil > Date.now()) {
    return {
      isBlocked: true,
      blockedUntil,
      remainingText: formatRemaining(blockedUntil - Date.now()),
      warningsCount: Number(row.warnings_count || 0),
    };
  }
  return {
    isBlocked: false,
    blockedUntil: null,
    remainingText: '',
    warningsCount: Number(row?.warnings_count || 0),
  };
}

async function getStudentStanding(studentId) {
  const row = await ensureStandingRow(studentId);
  const rewardPoints = Number(row.reward_points || 0);
  const penaltyPoints = Number(row.penalty_points || 0);
  const warningsCount = Number(row.warnings_count || 0);
  const blockedUntil = row.blocked_until ? Number(row.blocked_until) : null;
  const isBlocked = Boolean(blockedUntil && blockedUntil > Date.now());
  const netScore = rewardPoints - penaltyPoints;
  const events = await db.query(
    `SELECT id, event_type, points_delta, reason, created_by, created_at
     FROM account_events
     WHERE student_id = ?
     ORDER BY id DESC
     LIMIT 30`,
    [studentId]
  );

  return {
    studentId,
    rewardPoints,
    penaltyPoints,
    netScore,
    tier: computeTier(netScore),
    warningsCount,
    warningThreshold: WARNING_BLOCK_THRESHOLD,
    warningsRemainingBeforeBlock: Math.max(0, WARNING_BLOCK_THRESHOLD + 1 - warningsCount),
    isBlocked,
    blockedUntil,
    remainingText: isBlocked ? formatRemaining(blockedUntil - Date.now()) : '',
    maintenanceMode: Boolean(row.maintenance_mode),
    lastReason: row.last_reason || '',
    events,
  };
}

async function applyStandingAction({
  studentId,
  eventType,
  points = 0,
  reason,
  actorEmail = 'system',
  actorRole = 'admin',
  resetWarnings = false,
  ipAddress = '',
}) {
  const row = await ensureStandingRow(studentId);
  const cleanReason = String(reason || '').trim() || `Account ${eventType}`;
  const amount = Math.max(0, Math.round(Number(points) || 0));

  let rewardPoints = Number(row.reward_points || 0);
  let penaltyPoints = Number(row.penalty_points || 0);
  let warningsCount = Number(row.warnings_count || 0);
  let blockedUntil = row.blocked_until ? Number(row.blocked_until) : null;
  let pointsDelta = 0;
  let autoBlocked = false;

  if (eventType === 'reward') {
    rewardPoints += amount;
    pointsDelta = amount;
    await db.execute(
      `INSERT INTO notifications (student_id, title, message, type, is_read) VALUES (?, ?, ?, 'system', 0)`,
      [studentId, `Reward Earned (+${amount} pts)`, cleanReason]
    );
  } else if (eventType === 'penalty') {
    penaltyPoints += amount;
    pointsDelta = -amount;
    await db.execute(
      `INSERT INTO notifications (student_id, title, message, type, is_read) VALUES (?, ?, ?, 'system', 0)`,
      [studentId, `Penalty Applied (-${amount} pts)`, cleanReason]
    );
  } else if (eventType === 'warning') {
    warningsCount += 1;
    if (warningsCount > WARNING_BLOCK_THRESHOLD) {
      blockedUntil = Date.now() + BLOCK_DURATION_MS;
      autoBlocked = true;
      await db.execute(
        `INSERT INTO notifications (student_id, title, message, type, is_read) VALUES (?, ?, ?, 'system', 0)`,
        [
          studentId,
          'Account Blocked for 24 Hours',
          `Your account received warning #${warningsCount} (more than ${WARNING_BLOCK_THRESHOLD} warnings) and is temporarily blocked for 24 hours. Reason: ${cleanReason}`,
        ]
      );
    } else {
      await db.execute(
        `INSERT INTO notifications (student_id, title, message, type, is_read) VALUES (?, ?, ?, 'system', 0)`,
        [
          studentId,
          `Account Warning (${warningsCount}/${WARNING_BLOCK_THRESHOLD})`,
          `${cleanReason}. Receiving more than ${WARNING_BLOCK_THRESHOLD} warnings will block your account for 24 hours.`,
        ]
      );
    }
  } else if (eventType === 'unblock') {
    blockedUntil = null;
    if (resetWarnings) warningsCount = 0;
    await db.execute(
      `INSERT INTO notifications (student_id, title, message, type, is_read) VALUES (?, ?, ?, 'system', 0)`,
      [
        studentId,
        'Account Block Lifted',
        resetWarnings
          ? `Your 24-hour block has been lifted and warnings were reset. Note: ${cleanReason}`
          : `Your 24-hour block has been lifted. Note: ${cleanReason}`,
      ]
    );
  }

  await db.execute(
    `UPDATE account_standing
     SET reward_points = ?, penalty_points = ?, warnings_count = ?, blocked_until = ?, last_reason = ?, updated_at = CURRENT_TIMESTAMP
     WHERE student_id = ?`,
    [rewardPoints, penaltyPoints, warningsCount, blockedUntil, cleanReason, studentId]
  );

  await db.execute(
    `INSERT INTO account_events (student_id, event_type, points_delta, reason, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [studentId, autoBlocked ? 'block' : eventType, pointsDelta, cleanReason, actorEmail]
  );

  await logAudit({
    actorEmail,
    actorRole,
    action: autoBlocked ? 'ACCOUNT_AUTO_BLOCKED_24H' : `ACCOUNT_${eventType.toUpperCase()}`,
    targetType: 'student',
    targetId: studentId,
    details: `${cleanReason}${pointsDelta ? ` (${pointsDelta > 0 ? '+' : ''}${pointsDelta} pts)` : ''}${
      eventType === 'warning' ? ` [warning #${warningsCount}]` : ''
    }`,
    ipAddress,
  });

  const standing = await getStudentStanding(studentId);
  return { standing, autoBlocked };
}

async function getMaintenanceStatus() {
  const modeRow = await db.queryOne(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'maintenance_mode'"
  );
  const msgRow = await db.queryOne(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'maintenance_message'"
  );
  return {
    enabled: modeRow?.setting_value === '1',
    message:
      msgRow?.setting_value ||
      'Scheduled account maintenance is in progress. Normal access will resume shortly.',
  };
}

async function setMaintenanceStatus({ enabled, message }) {
  const val = enabled ? '1' : '0';
  const cleanMsg =
    String(message || '').trim() ||
    'Scheduled account maintenance is in progress. Normal access will resume shortly.';

  const existingMode = await db.queryOne(
    "SELECT setting_key FROM site_settings WHERE setting_key = 'maintenance_mode'"
  );
  if (existingMode) {
    await db.execute(
      "UPDATE site_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = 'maintenance_mode'",
      [val]
    );
  } else {
    await db.execute(
      "INSERT INTO site_settings (setting_key, setting_value) VALUES ('maintenance_mode', ?)",
      [val]
    );
  }

  const existingMsg = await db.queryOne(
    "SELECT setting_key FROM site_settings WHERE setting_key = 'maintenance_message'"
  );
  if (existingMsg) {
    await db.execute(
      "UPDATE site_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = 'maintenance_message'",
      [cleanMsg]
    );
  } else {
    await db.execute(
      "INSERT INTO site_settings (setting_key, setting_value) VALUES ('maintenance_message', ?)",
      [cleanMsg]
    );
  }

  return { enabled: Boolean(enabled), message: cleanMsg };
}

module.exports = {
  WARNING_BLOCK_THRESHOLD,
  BLOCK_DURATION_MS,
  checkStudentBlock,
  getStudentStanding,
  applyStandingAction,
  getMaintenanceStatus,
  setMaintenanceStatus,
};

const db = require('../config/db');
const { deleteStoredFile } = require('../services/storageService');
const { logAudit } = require('../services/auditService');
const {
  applyStandingAction,
  getStudentStanding,
  getMaintenanceStatus,
  setMaintenanceStatus,
} = require('../services/standingService');
const {
  getAutoMaintenanceStatus,
  updateAutoMaintenanceConfig,
  unlockMaintenanceTestingWindow,
  runAutoMaintenanceNow,
  getDatabaseIntegrityReport,
  cleanupDuplicateIdentities,
} = require('../services/maintenanceService');
const { extendAdminSignupWindow } = require('./authController');
const { sanitizeText } = require('../middleware/validate');

async function getAnalytics(_req, res) {
  try {
    const summary = await db.queryOne(`
      SELECT
        (SELECT COUNT(*) FROM students) AS total_students,
        (SELECT COUNT(*) FROM students WHERE is_active = 1) AS active_students,
        (SELECT COUNT(*) FROM notes) AS total_notes,
        (SELECT COUNT(*) FROM notes WHERE status = 'approved') AS approved_notes,
        (SELECT COUNT(*) FROM notes WHERE status = 'pending') AS pending_notes,
        (SELECT COUNT(*) FROM notes WHERE status = 'rejected') AS rejected_notes,
        (SELECT COALESCE(SUM(download_count), 0) FROM notes) AS total_downloads,
        (SELECT COUNT(*) FROM reviews) AS total_reviews,
        (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports
    `);

    const byDepartmentRaw = await db.query(`
      SELECT d.code, d.name, COUNT(n.id) AS notes_count, COALESCE(SUM(n.download_count), 0) AS downloads_count
      FROM departments d
      LEFT JOIN notes n ON n.department_id = d.id
      GROUP BY d.id, d.code, d.name
      ORDER BY notes_count DESC
    `);

    const byCategoryRaw = await db.query(`
      SELECT c.name, c.slug, COUNT(n.id) AS notes_count
      FROM categories c
      LEFT JOIN notes n ON n.category_id = c.id
      GROUP BY c.id, c.name, c.slug
      ORDER BY notes_count DESC
    `);

    const topNotes = await db.query(`
      SELECT n.id, n.title, n.download_count, n.file_type, sub.code AS subject_code
      FROM notes n
      JOIN subjects sub ON sub.id = n.subject_id
      WHERE n.status = 'approved'
      ORDER BY n.download_count DESC
      LIMIT 5
    `);

    const byDepartment = byDepartmentRaw.map((row) => ({
      code: row.code,
      name: row.name,
      notesCount: Number(row.notes_count ?? row.notesCount ?? row.notescount ?? 0),
      downloadsCount: Number(row.downloads_count ?? row.downloadsCount ?? row.downloadscount ?? 0),
    }));

    const byCategory = byCategoryRaw.map((row) => ({
      name: row.name,
      slug: row.slug,
      notesCount: Number(row.notes_count ?? row.notesCount ?? row.notescount ?? 0),
    }));

    return res.json({
      summary: {
        totalStudents: Number(summary?.total_students ?? summary?.totalStudents ?? 0),
        activeStudents: Number(summary?.active_students ?? summary?.activeStudents ?? 0),
        totalNotes: Number(summary?.total_notes ?? summary?.totalNotes ?? 0),
        approvedNotes: Number(summary?.approved_notes ?? summary?.approvedNotes ?? 0),
        pendingNotes: Number(summary?.pending_notes ?? summary?.pendingNotes ?? 0),
        rejectedNotes: Number(summary?.rejected_notes ?? summary?.rejectedNotes ?? 0),
        totalDownloads: Number(summary?.total_downloads ?? summary?.totalDownloads ?? 0),
        totalReviews: Number(summary?.total_reviews ?? summary?.totalReviews ?? 0),
        openReports: Number(summary?.open_reports ?? summary?.openReports ?? 0),
      },
      byDepartment,
      byCategory,
      topNotes,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load analytics' });
  }
}

async function listStudents(_req, res) {
  try {
    const students = await db.query(`
      SELECT s.id, s.full_name, s.email, s.roll_number, s.is_active, s.avatar_color, s.created_at,
             d.code AS department_code, d.name AS department_name,
             sem.label AS semester_label,
             (SELECT COUNT(*) FROM notes n WHERE n.student_id = s.id) AS uploads_count
      FROM students s
      LEFT JOIN departments d ON d.id = s.department_id
      LEFT JOIN semesters sem ON sem.id = s.semester_id
      ORDER BY s.created_at DESC
    `);
    return res.json({ students });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch students' });
  }
}

async function toggleStudentStatus(req, res) {
  try {
    const studentId = Number(req.params.id);
    const student = await db.queryOne('SELECT id, email, is_active FROM students WHERE id = ?', [studentId]);
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }
    const nextStatus = student.is_active ? 0 : 1;
    await db.execute('UPDATE students SET is_active = ? WHERE id = ?', [nextStatus, studentId]);
    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: nextStatus ? 'STUDENT_ACTIVATED' : 'STUDENT_SUSPENDED',
      targetType: 'student',
      targetId: studentId,
      details: student.email,
      ipAddress: req.ip,
    });
    return res.json({ id: studentId, isActive: Boolean(nextStatus) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update student status' });
  }
}

async function listAllNotes(req, res) {
  try {
    const { status } = req.query;
    const where = status && ['pending', 'approved', 'rejected'].includes(status) ? 'WHERE n.status = ?' : '';
    const params = where ? [status] : [];

    const notes = await db.query(
      `SELECT n.*, s.full_name AS author_name, s.email AS author_email,
              d.code AS department_code, sem.label AS semester_label,
              sub.code AS subject_code, sub.name AS subject_name,
              cat.name AS category_name
       FROM notes n
       JOIN students s ON s.id = n.student_id
       JOIN departments d ON d.id = n.department_id
       JOIN semesters sem ON sem.id = n.semester_id
       JOIN subjects sub ON sub.id = n.subject_id
       JOIN categories cat ON cat.id = n.category_id
       ${where}
       ORDER BY CASE WHEN n.status = 'pending' THEN 0 ELSE 1 END, n.created_at DESC`,
      params
    );

    return res.json({ notes });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load moderation queue' });
  }
}

async function approveNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const note = await db.queryOne('SELECT id, student_id, title FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    await db.execute(
      "UPDATE notes SET status = 'approved', rejection_reason = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [noteId]
    );

    await db.execute(
      'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
      [note.student_id, 'Note Approved', `Your note "${note.title}" has been approved and is now live.`, 'approval']
    );

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'NOTE_APPROVED',
      targetType: 'note',
      targetId: noteId,
      details: note.title,
      ipAddress: req.ip,
    });

    return res.json({ id: noteId, status: 'approved' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to approve note' });
  }
}

async function rejectNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const { reason } = req.body || {};
    const note = await db.queryOne('SELECT id, student_id, title FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const rejectionReason = sanitizeText(reason, 255) || 'Does not meet academic formatting guidelines';
    await db.execute(
      "UPDATE notes SET status = 'rejected', rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [rejectionReason, noteId]
    );

    await db.execute(
      'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
      [note.student_id, 'Note Needs Revision', `"${note.title}" was rejected: ${rejectionReason}`, 'approval']
    );

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'NOTE_REJECTED',
      targetType: 'note',
      targetId: noteId,
      details: rejectionReason,
      ipAddress: req.ip,
    });

    return res.json({ id: noteId, status: 'rejected', reason: rejectionReason });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reject note' });
  }
}

async function removeNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const note = await db.queryOne('SELECT id, title, storage_key, storage_provider FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    await db.execute('DELETE FROM notes WHERE id = ?', [noteId]);
    await deleteStoredFile(note.storage_key, note.storage_provider);

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'NOTE_REMOVED',
      targetType: 'note',
      targetId: noteId,
      details: note.title,
      ipAddress: req.ip,
    });

    return res.json({ message: 'Note permanently removed' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete note' });
  }
}

async function createDepartment(req, res) {
  try {
    const { code, name, description } = req.body || {};
    if (!code || !name) {
      return res.status(400).json({ error: 'Department code and name are required' });
    }

    const normalizedCode = sanitizeText(code, 20).toUpperCase();
    const existing = await db.queryOne('SELECT id FROM departments WHERE code = ?', [normalizedCode]);
    if (existing) {
      return res.status(409).json({ error: 'Department code already exists' });
    }

    const result = await db.execute(
      'INSERT INTO departments (code, name, description) VALUES (?, ?, ?)',
      [normalizedCode, sanitizeText(name, 120), sanitizeText(description, 500)]
    );
    const dept = await db.queryOne('SELECT * FROM departments WHERE id = ?', [result.insertId]);
    return res.status(201).json({ department: dept });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create department' });
  }
}

async function createSubject(req, res) {
  try {
    const { departmentId, semesterId, code, name, credits } = req.body || {};
    if (!departmentId || !semesterId || !code || !name) {
      return res.status(400).json({ error: 'Department, semester, subject code, and name are required' });
    }

    const normalizedCode = sanitizeText(code, 20).toUpperCase();
    const existing = await db.queryOne('SELECT id FROM subjects WHERE code = ?', [normalizedCode]);
    if (existing) {
      return res.status(409).json({ error: 'Subject code already exists' });
    }

    const result = await db.execute(
      'INSERT INTO subjects (department_id, semester_id, code, name, credits) VALUES (?, ?, ?, ?, ?)',
      [Number(departmentId), Number(semesterId), normalizedCode, sanitizeText(name, 150), credits ? Number(credits) : 4]
    );
    const subject = await db.queryOne('SELECT * FROM subjects WHERE id = ?', [result.insertId]);
    return res.status(201).json({ subject });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create subject' });
  }
}

async function listReports(_req, res) {
  try {
    const reports = await db.query(`
      SELECT r.*, n.title AS note_title, s.full_name AS reporter_name
      FROM reports r
      JOIN notes n ON n.id = r.note_id
      JOIN students s ON s.id = r.student_id
      ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC
    `);
    return res.json({ reports });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load reports' });
  }
}

async function resolveReport(req, res) {
  try {
    const reportId = Number(req.params.id);
    const { status = 'resolved' } = req.body || {};
    if (!['resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'Status must be resolved or dismissed' });
    }
    await db.execute('UPDATE reports SET status = ? WHERE id = ?', [status, reportId]);
    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: `REPORT_${status.toUpperCase()}`,
      targetType: 'report',
      targetId: reportId,
      ipAddress: req.ip,
    });
    return res.json({ id: reportId, status });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update report' });
  }
}

async function listAuditLogs(_req, res) {
  try {
    const logs = await db.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60');
    return res.json({ logs });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load audit logs' });
  }
}

async function listStanding(_req, res) {
  try {
    const students = await db.query(
      'SELECT id, full_name, email, roll_number, is_active FROM students ORDER BY id ASC'
    );
    const items = await Promise.all(
      students.map(async (s) => {
        const standing = await getStudentStanding(s.id);
        return {
          id: s.id,
          fullName: s.full_name,
          email: s.email,
          rollNumber: s.roll_number || '',
          isActive: Boolean(s.is_active),
          ...standing,
        };
      })
    );
    const maintenance = await getMaintenanceStatus();
    return res.json({ students: items, maintenance });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load account standing list' });
  }
}

async function grantReward(req, res) {
  try {
    const studentId = Number(req.params.id);
    const { points = 10, reason = 'Quality note contribution' } = req.body || {};
    const { standing } = await applyStandingAction({
      studentId,
      eventType: 'reward',
      points: Math.max(1, Number(points) || 10),
      reason,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({ message: 'Reward points awarded.', standing });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to award reward' });
  }
}

async function applyPenalty(req, res) {
  try {
    const studentId = Number(req.params.id);
    const { points = 10, reason = 'Policy violation penalty' } = req.body || {};
    const { standing } = await applyStandingAction({
      studentId,
      eventType: 'penalty',
      points: Math.max(1, Number(points) || 10),
      reason,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({ message: 'Penalty points applied.', standing });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to apply penalty' });
  }
}

async function issueWarning(req, res) {
  try {
    const studentId = Number(req.params.id);
    const { reason = 'Community guidelines violation' } = req.body || {};
    const { standing, autoBlocked } = await applyStandingAction({
      studentId,
      eventType: 'warning',
      reason,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({
      message: autoBlocked
        ? `Warning #${standing.warningsCount} issued. Account automatically blocked for 24 hours!`
        : `Warning ${standing.warningsCount}/7 issued.`,
      autoBlocked,
      standing,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to issue warning' });
  }
}

async function unblockStudent(req, res) {
  try {
    const studentId = Number(req.params.id);
    const { resetWarnings = true, reason = 'Block lifted by administrator' } = req.body || {};
    const { standing } = await applyStandingAction({
      studentId,
      eventType: 'unblock',
      reason,
      resetWarnings: Boolean(resetWarnings),
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({ message: 'Student account unblocked.', standing });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to unblock student' });
  }
}

async function getMaintenance(_req, res) {
  try {
    const [maintenance, autoMaintenance] = await Promise.all([
      getMaintenanceStatus(),
      getAutoMaintenanceStatus(),
    ]);
    return res.json({ maintenance, autoMaintenance });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load maintenance status' });
  }
}

async function runMaintenanceCycle(req, res) {
  try {
    const autoMaintenance = await runAutoMaintenanceNow({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({
      message: '7-day website maintenance cycle completed!',
      autoMaintenance,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to run maintenance cycle' });
  }
}

async function updateAutoMaintenanceSchedule(req, res) {
  try {
    const {
      enabled = true,
      windowStartDay = 1,
      windowEndDay = 4,
      durationMinutes = 20,
    } = req.body || {};
    const autoMaintenance = await updateAutoMaintenanceConfig({
      enabled: Boolean(enabled),
      windowStartDay: Number(windowStartDay) || 1,
      windowEndDay: Number(windowEndDay) || 4,
      durationMinutes: Number(durationMinutes) || 20,
    });
    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'AUTO_MAINTENANCE_UPDATED',
      details: `${autoMaintenance.enabled ? 'Enabled' : 'Paused'} (${autoMaintenance.scheduleLabel})`,
      ipAddress: req.ip,
    });
    return res.json({
      message: autoMaintenance.enabled
        ? `Auto-maintenance scheduled for ${autoMaintenance.scheduleLabel}.`
        : 'Auto-maintenance paused.',
      autoMaintenance,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update schedule' });
  }
}

async function updateMaintenance(req, res) {
  try {
    const { enabled = false, message = '' } = req.body || {};
    const maintenance = await setMaintenanceStatus({ enabled: Boolean(enabled), message });
    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: enabled ? 'MAINTENANCE_ENABLED' : 'MAINTENANCE_DISABLED',
      details: maintenance.message,
      ipAddress: req.ip,
    });
    return res.json({
      message: maintenance.enabled
        ? 'Account maintenance mode enabled.'
        : 'Account maintenance mode disabled.',
      maintenance,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update maintenance mode' });
  }
}

async function unlockMaintenanceOneHour(req, res) {
  try {
    const minutes = Math.max(5, Math.min(120, Number(req.body?.minutes) || 60));
    const autoMaintenance = await unlockMaintenanceTestingWindow({
      minutes,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({
      message: `Server maintenance unlocked for ${minutes} minutes of testing.`,
      autoMaintenance,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to unlock maintenance testing window' });
  }
}

async function unlockAdminSignup(req, res) {
  try {
    const minutes = Math.max(5, Math.min(120, Number(req.body?.minutes) || 66));
    const adminSignup = await extendAdminSignupWindow({
      minutes,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({
      message: `Admin account registration window opened for ${minutes} minutes.`,
      adminSignup,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to extend admin signup window' });
  }
}

async function getDatabaseIntegrity(_req, res) {
  try {
    const report = await getDatabaseIntegrityReport();
    return res.json({ integrity: report });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to inspect database integrity' });
  }
}

async function runDatabaseCleanup(req, res) {
  try {
    const result = await cleanupDuplicateIdentities({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      ipAddress: req.ip,
    });
    return res.json({
      message: result.summary,
      ...result,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to clean duplicate records' });
  }
}

async function getStudentDetails(req, res) {
  try {
    const studentId = Number(req.params.id);
    if (!studentId || Number.isNaN(studentId)) {
      return res.status(400).json({ error: 'Valid student ID is required' });
    }

    const student = await db.queryOne(
      `SELECT s.id, s.full_name, s.email, s.roll_number, s.department_id, s.semester_id,
              s.bio, s.avatar_color, s.is_active, s.created_at,
              d.code AS department_code, d.name AS department_name,
              sem.label AS semester_label
       FROM students s
       LEFT JOIN departments d ON d.id = s.department_id
       LEFT JOIN semesters sem ON sem.id = s.semester_id
       WHERE s.id = ?`,
      [studentId]
    );

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const [standing, subRow, payments, uploads, counts, spRow] = await Promise.all([
      getStudentStanding(studentId).catch(() => null),
      db.queryOne(
        'SELECT plan_code, billing_cycle, status, price_inr, updated_at FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
        [studentId, 'student']
      ).catch(() => null),
      db.query(
        `SELECT id, razorpay_order_id, razorpay_payment_id, plan_code, billing_cycle, amount_inr, status, payment_method, created_at
         FROM payment_orders
         WHERE user_id = ? AND user_role = 'student'
         ORDER BY id DESC
         LIMIT 15`,
        [studentId]
      ).catch(() => []),
      db.query(
        `SELECT n.id, n.title, n.file_type, n.status, n.download_count, n.unit_number, n.created_at,
                sub.code AS subject_code, sub.name AS subject_name, cat.name AS category_name
         FROM notes n
         LEFT JOIN subjects sub ON sub.id = n.subject_id
         LEFT JOIN categories cat ON cat.id = n.category_id
         WHERE n.student_id = ?
         ORDER BY n.created_at DESC
         LIMIT 20`,
        [studentId]
      ).catch(() => []),
      db.queryOne(
        `SELECT
          (SELECT COUNT(*) FROM notes WHERE student_id = ?) AS uploads_count,
          (SELECT COUNT(*) FROM notes WHERE student_id = ? AND status = 'approved') AS approved_uploads_count,
          (SELECT COALESCE(SUM(download_count), 0) FROM notes WHERE student_id = ?) AS total_downloads_received,
          (SELECT COUNT(*) FROM bookmarks WHERE student_id = ?) AS bookmarks_count,
          (SELECT COUNT(*) FROM downloads WHERE student_id = ?) AS downloads_count,
          (SELECT COUNT(*) FROM reviews WHERE student_id = ?) AS reviews_count`,
        [studentId, studentId, studentId, studentId, studentId, studentId]
      ).catch(() => ({})),
      db.queryOne(
        'SELECT biometric_enabled, platform_label, updated_at FROM security_passes WHERE user_id = ? AND user_role = ?',
        [studentId, 'student']
      ).catch(() => null),
    ]);

    return res.json({
      student: {
        id: student.id,
        fullName: student.full_name,
        email: student.email,
        rollNumber: student.roll_number || '',
        departmentId: student.department_id,
        departmentCode: student.department_code || '',
        departmentName: student.department_name || '',
        semesterId: student.semester_id,
        semesterLabel: student.semester_label || '',
        bio: student.bio || '',
        avatarColor: student.avatar_color || '#2563EB',
        isActive: Boolean(student.is_active),
        createdAt: student.created_at,
      },
      stats: {
        uploadsCount: Number(counts?.uploads_count ?? 0),
        approvedUploadsCount: Number(counts?.approved_uploads_count ?? 0),
        totalDownloadsReceived: Number(counts?.total_downloads_received ?? 0),
        bookmarksCount: Number(counts?.bookmarks_count ?? 0),
        downloadsCount: Number(counts?.downloads_count ?? 0),
        reviewsCount: Number(counts?.reviews_count ?? 0),
      },
      standing,
      subscription: {
        planCode: subRow?.plan_code || 'free',
        billingCycle: subRow?.billing_cycle || 'monthly',
        status: subRow?.status || 'active',
        priceInr: Number(subRow?.price_inr ?? 0),
        updatedAt: subRow?.updated_at || null,
      },
      securityPass: {
        enabled: Boolean(spRow),
        biometricEnabled: Boolean(spRow?.biometric_enabled),
        platformLabel: spRow?.platform_label || '',
        updatedAt: spRow?.updated_at || null,
      },
      payments: (payments || []).map((p) => ({
        id: p.id,
        orderId: p.razorpay_order_id,
        paymentId: p.razorpay_payment_id || '',
        planCode: p.plan_code,
        billingCycle: p.billing_cycle,
        amountInr: Number(p.amount_inr ?? 0),
        status: p.status,
        paymentMethod: p.payment_method || '',
        createdAt: p.created_at,
      })),
      uploads: (uploads || []).map((u) => ({
        id: u.id,
        title: u.title,
        fileType: u.file_type,
        status: u.status,
        downloadCount: Number(u.download_count ?? 0),
        unitNumber: u.unit_number,
        subjectCode: u.subject_code || '',
        subjectName: u.subject_name || '',
        categoryName: u.category_name || '',
        createdAt: u.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load student details' });
  }
}

module.exports = {
  getAnalytics,
  listStudents,
  getStudentDetails,
  toggleStudentStatus,
  listAllNotes,
  approveNote,
  rejectNote,
  removeNote,
  createDepartment,
  createSubject,
  listReports,
  resolveReport,
  listAuditLogs,
  listStanding,
  grantReward,
  applyPenalty,
  issueWarning,
  unblockStudent,
  getMaintenance,
  updateMaintenance,
  runMaintenanceCycle,
  updateAutoMaintenanceSchedule,
  unlockMaintenanceOneHour,
  unlockAdminSignup,
  getDatabaseIntegrity,
  runDatabaseCleanup,
};

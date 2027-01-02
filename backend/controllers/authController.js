const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const db = require('../config/db');
const { signToken, revokeToken } = require('../middleware/auth');
const { sanitizeText, isValidEmail, validatePasswordStrength } = require('../middleware/validate');
const { logAudit } = require('../services/auditService');
const { checkStudentBlock, getStudentStanding } = require('../services/standingService');

// In-memory brute-force protection per email
const failedLoginTracker = new Map();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 3 * 60 * 1000;

function checkLockout(email) {
  const rec = failedLoginTracker.get(email);
  if (!rec) return null;
  if (rec.lockedUntil && Date.now() < rec.lockedUntil) {
    return Math.max(1, Math.ceil((rec.lockedUntil - Date.now()) / 1000));
  }
  if (rec.lockedUntil && Date.now() >= rec.lockedUntil) {
    failedLoginTracker.delete(email);
  }
  return null;
}

function recordFailedLogin(email) {
  const rec = failedLoginTracker.get(email) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_FAILED_ATTEMPTS) {
    rec.lockedUntil = Date.now() + LOCKOUT_MS;
  }
  failedLoginTracker.set(email, rec);
  return rec;
}

function clearFailedLogin(email) {
  failedLoginTracker.delete(email);
}

function sanitizeStudent(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    rollNumber: row.roll_number,
    departmentId: row.department_id,
    departmentCode: row.department_code || null,
    departmentName: row.department_name || null,
    semesterId: row.semester_id,
    semesterLabel: row.semester_label || null,
    bio: row.bio || '',
    avatarColor: row.avatar_color || '#2563EB',
    isActive: Boolean(row.is_active),
    role: 'student',
    createdAt: row.created_at,
  };
}

async function register(req, res) {
  try {
    const {
      fullName,
      email,
      password,
      rollNumber,
      departmentId,
      semesterId,
      bio,
      planCode = 'free',
      billingCycle = 'monthly',
      paymentOrderId,
      paymentToken,
    } = req.body || {};

    const cleanName = sanitizeText(fullName, 120);
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const requestedPlanCode = String(planCode || 'free').toLowerCase();
    const requestedPlan = PLAN_CATALOG.find((p) => p.code === requestedPlanCode);
    const requestedCycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';

    if (!cleanName || !normalizedEmail || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required' });
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid college email address' });
    }
    if (!requestedPlan) {
      return res.status(400).json({ error: 'Invalid plan selected. Choose free, pro, or campus.' });
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      return res.status(400).json({ error: pwError });
    }

    // Step 1: Paid plans require verified Razorpay payment BEFORE account creation
    let verifiedGuestOrder = null;
    if (requestedPlan.code !== 'free') {
      if (!paymentOrderId || !paymentToken) {
        return res.status(402).json({
          error: `Razorpay payment verification is required before creating a ${requestedPlan.name} account.`,
          code: 'PAYMENT_REQUIRED',
        });
      }
      verifiedGuestOrder = await db.queryOne(
        'SELECT * FROM payment_orders WHERE razorpay_order_id = ? AND registration_token = ?',
        [String(paymentOrderId), String(paymentToken)]
      );
      if (!verifiedGuestOrder || verifiedGuestOrder.status !== 'paid') {
        return res.status(402).json({
          error: 'Payment has not been verified yet. Please complete Razorpay checkout first.',
          code: 'PAYMENT_NOT_VERIFIED',
        });
      }
      if (Number(verifiedGuestOrder.registration_used) === 1 || Number(verifiedGuestOrder.user_id) > 0) {
        return res.status(409).json({
          error: 'This payment order has already been used to activate an account.',
          code: 'PAYMENT_ALREADY_USED',
        });
      }
      if (verifiedGuestOrder.plan_code !== requestedPlan.code) {
        return res.status(400).json({
          error: 'Verified payment plan does not match the selected plan.',
        });
      }
      if (verifiedGuestOrder.guest_email && verifiedGuestOrder.guest_email.toLowerCase() !== normalizedEmail) {
        return res.status(400).json({
          error: `Please register with the same email used during Razorpay checkout (${verifiedGuestOrder.guest_email}).`,
        });
      }
    }

    const existing = await db.queryOne('SELECT id FROM students WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const cleanRoll = rollNumber ? sanitizeText(rollNumber, 40).toUpperCase() : null;
    if (cleanRoll) {
      const existingRoll = await db.queryOne('SELECT id FROM students WHERE UPPER(roll_number) = ?', [cleanRoll]);
      if (existingRoll) {
        return res.status(409).json({ error: 'Roll number is already registered' });
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const colors = ['#2563EB', '#0F766E', '#7C3AED', '#B45309', '#BE123C'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];

    const result = await db.execute(
      `INSERT INTO students (full_name, email, password_hash, roll_number, department_id, semester_id, bio, avatar_color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cleanName,
        normalizedEmail,
        passwordHash,
        cleanRoll,
        departmentId ? Number(departmentId) : null,
        semesterId ? Number(semesterId) : null,
        sanitizeText(bio, 500),
        avatarColor,
      ]
    );

    const student = await db.queryOne(
      `SELECT s.*, d.code AS department_code, d.name AS department_name, sem.label AS semester_label
       FROM students s
       LEFT JOIN departments d ON d.id = s.department_id
       LEFT JOIN semesters sem ON sem.id = s.semester_id
       WHERE s.id = ?`,
      [result.insertId]
    );

    if (verifiedGuestOrder) {
      await db.execute(
        `UPDATE payment_orders
         SET user_id = ?, user_role = 'student', registration_used = 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [student.id, verifiedGuestOrder.id]
      );
      await upsertUserSubscription(
        student.id,
        'student',
        requestedPlan,
        verifiedGuestOrder.billing_cycle || requestedCycle,
        Number(verifiedGuestOrder.amount_inr)
      );
    } else {
      const existingSub = await db.queryOne(
        'SELECT id FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
        [student.id, 'student']
      );
      if (!existingSub) {
        await db.execute(
          `INSERT INTO user_subscriptions (user_id, user_role, plan_code, billing_cycle, status, price_inr)
           VALUES (?, 'student', 'free', 'monthly', 'active', 0)`,
          [student.id]
        );
      }
    }

    const token = signToken({ id: student.id, email: student.email, role: 'student' });

    await logAudit({
      actorEmail: student.email,
      actorRole: 'student',
      action: 'STUDENT_REGISTER',
      targetType: 'student',
      targetId: student.id,
      details: verifiedGuestOrder
        ? `Registered paid ${requestedPlan.code.toUpperCase()} account (order=${verifiedGuestOrder.razorpay_order_id})`
        : `Registered free student account (${cleanRoll || 'no roll'})`,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      token,
      user: sanitizeStudent(student),
      subscription: {
        planCode: requestedPlan.code,
        planName: requestedPlan.name,
        billingCycle: verifiedGuestOrder ? verifiedGuestOrder.billing_cycle : 'monthly',
        status: 'active',
        paymentVerified: Boolean(verifiedGuestOrder),
        priceInr: verifiedGuestOrder ? Number(verifiedGuestOrder.amount_inr) : 0,
      },
    });
  } catch (err) {
    if (err?.code === '23505' || err?.code === 'ER_DUP_ENTRY' || /UNIQUE constraint/i.test(err?.message || '')) {
      return res.status(409).json({ error: 'An account with this email or roll number already exists' });
    }
    return res.status(500).json({ error: err.message || 'Registration failed' });
  }
}

async function login(req, res) {
  try {
    const { email, password, role } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const lockRemaining = checkLockout(normalizedEmail);
    if (lockRemaining) {
      return res.status(423).json({
        error: `Account temporarily locked due to failed attempts. Try again in ${lockRemaining}s.`,
      });
    }

    if (role === 'admin') {
      const admin = await db.queryOne('SELECT * FROM admins WHERE email = ?', [normalizedEmail]);
      if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
        recordFailedLogin(normalizedEmail);
        await logAudit({
          actorEmail: normalizedEmail,
          actorRole: 'admin',
          action: 'LOGIN_FAILED',
          details: 'Invalid admin credentials',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid admin credentials' });
      }
      clearFailedLogin(normalizedEmail);
      const token = signToken({ id: admin.id, email: admin.email, role: admin.role || 'admin' });
      await logAudit({
        actorEmail: admin.email,
        actorRole: admin.role || 'admin',
        action: 'ADMIN_LOGIN',
        targetType: 'admin',
        targetId: admin.id,
        details: 'Admin authenticated',
        ipAddress: req.ip,
      });
      return res.json({
        token,
        user: {
          id: admin.id,
          fullName: admin.full_name,
          email: admin.email,
          role: admin.role || 'admin',
          isAdmin: true,
        },
      });
    }

    const student = await db.queryOne(
      `SELECT s.*, d.code AS department_code, d.name AS department_name, sem.label AS semester_label
       FROM students s
       LEFT JOIN departments d ON d.id = s.department_id
       LEFT JOIN semesters sem ON sem.id = s.semester_id
       WHERE s.email = ?`,
      [normalizedEmail]
    );

    if (!student) {
      const admin = await db.queryOne('SELECT * FROM admins WHERE email = ?', [normalizedEmail]);
      if (admin && (await bcrypt.compare(password, admin.password_hash))) {
        clearFailedLogin(normalizedEmail);
        const token = signToken({ id: admin.id, email: admin.email, role: admin.role || 'admin' });
        await logAudit({
          actorEmail: admin.email,
          actorRole: admin.role || 'admin',
          action: 'ADMIN_LOGIN',
          targetType: 'admin',
          targetId: admin.id,
          ipAddress: req.ip,
        });
        return res.json({
          token,
          user: {
            id: admin.id,
            fullName: admin.full_name,
            email: admin.email,
            role: admin.role || 'admin',
            isAdmin: true,
          },
        });
      }
      recordFailedLogin(normalizedEmail);
      await logAudit({
        actorEmail: normalizedEmail,
        actorRole: 'guest',
        action: 'LOGIN_FAILED',
        details: 'Unknown account',
        ipAddress: req.ip,
      });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!student.is_active) {
      return res.status(403).json({ error: 'Your student account has been deactivated by an administrator' });
    }

    const blockStatus = await checkStudentBlock(student.id);
    if (blockStatus.isBlocked) {
      return res.status(403).json({
        error: `Account temporarily blocked for 24 hours (${blockStatus.warningsCount} warnings — limit is 7). Try again in ${blockStatus.remainingText}.`,
        code: 'ACCOUNT_BLOCKED_24H',
        blockedUntil: blockStatus.blockedUntil,
      });
    }

    const valid = await bcrypt.compare(password, student.password_hash);
    if (!valid) {
      const rec = recordFailedLogin(normalizedEmail);
      await logAudit({
        actorEmail: normalizedEmail,
        actorRole: 'student',
        action: 'LOGIN_FAILED',
        details: `Wrong password (attempt ${rec.count}/${MAX_FAILED_ATTEMPTS})`,
        ipAddress: req.ip,
      });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    clearFailedLogin(normalizedEmail);
    const token = signToken({ id: student.id, email: student.email, role: 'student' });
    await logAudit({
      actorEmail: student.email,
      actorRole: 'student',
      action: 'STUDENT_LOGIN',
      targetType: 'student',
      targetId: student.id,
      ipAddress: req.ip,
    });

    return res.json({
      token,
      user: sanitizeStudent(student),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Login failed' });
  }
}

async function logout(req, res) {
  revokeToken(req.token);
  await logAudit({
    actorEmail: req.user?.email || 'unknown',
    actorRole: req.user?.role || 'guest',
    action: 'LOGOUT',
    ipAddress: req.ip,
  });
  return res.json({ message: 'Logged out successfully' });
}

async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }

    const pwError = validatePasswordStrength(newPassword);
    if (pwError) {
      return res.status(400).json({ error: pwError });
    }

    const table = req.user.role === 'student' ? 'students' : 'admins';
    const account = await db.queryOne(`SELECT id, email, password_hash FROM ${table} WHERE id = ?`, [req.user.id]);
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const valid = await bcrypt.compare(currentPassword, account.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await db.execute(`UPDATE ${table} SET password_hash = ? WHERE id = ?`, [newHash, account.id]);

    // Revoke current JWT and issue a fresh token
    revokeToken(req.token);
    const newToken = signToken({ id: account.id, email: account.email, role: req.user.role });

    await logAudit({
      actorEmail: account.email,
      actorRole: req.user.role,
      action: 'PASSWORD_CHANGED',
      targetType: req.user.role === 'student' ? 'student' : 'admin',
      targetId: account.id,
      details: 'Password updated & previous token revoked',
      ipAddress: req.ip,
    });

    return res.json({ message: 'Password updated securely.', token: newToken });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to change password' });
  }
}

async function getProfile(req, res) {
  try {
    if (req.user.role !== 'student') {
      const admin = await db.queryOne('SELECT id, full_name, email, role, created_at FROM admins WHERE id = ?', [req.user.id]);
      if (!admin) return res.status(404).json({ error: 'Admin account not found' });

      const [adminStats, spRow, recentActivity] = await Promise.all([
        db.queryOne(
          `SELECT
            (SELECT COUNT(*) FROM students) AS total_students,
            (SELECT COUNT(*) FROM students WHERE is_active = 1) AS active_students,
            (SELECT COUNT(*) FROM notes) AS total_notes,
            (SELECT COUNT(*) FROM notes WHERE status = 'approved') AS approved_notes,
            (SELECT COUNT(*) FROM notes WHERE status = 'pending') AS pending_notes,
            (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports,
            (SELECT COUNT(*) FROM audit_logs) AS audit_events`
        ),
        db.queryOne(
          'SELECT biometric_enabled, platform_label, updated_at FROM security_passes WHERE user_id = ? AND user_role = ?',
          [admin.id, admin.role || 'admin']
        ),
        db.query(
          'SELECT id, action, target_type, details, created_at FROM audit_logs WHERE LOWER(actor_email) = LOWER(?) ORDER BY id DESC LIMIT 10',
          [admin.email]
        ),
      ]);

      return res.json({
        user: {
          id: admin.id,
          fullName: admin.full_name,
          email: admin.email,
          role: admin.role || 'admin',
          isAdmin: true,
          avatarColor: '#4F46E5',
          createdAt: admin.created_at,
        },
        stats: {
          totalStudents: Number(adminStats?.total_students ?? 0),
          activeStudents: Number(adminStats?.active_students ?? 0),
          totalNotes: Number(adminStats?.total_notes ?? 0),
          approvedNotes: Number(adminStats?.approved_notes ?? 0),
          pendingNotes: Number(adminStats?.pending_notes ?? 0),
          openReports: Number(adminStats?.open_reports ?? 0),
          auditEvents: Number(adminStats?.audit_events ?? 0),
        },
        securityPass: {
          enabled: Boolean(spRow),
          biometricEnabled: Boolean(spRow?.biometric_enabled),
          platformLabel: spRow?.platform_label || '',
          updatedAt: spRow?.updated_at || null,
        },
        recentActivity: (recentActivity || []).map((a) => ({
          id: a.id,
          action: a.action,
          targetType: a.target_type || '',
          details: a.details || '',
          createdAt: a.created_at,
        })),
      });
    }

    const student = await db.queryOne(
      `SELECT s.*, d.code AS department_code, d.name AS department_name, sem.label AS semester_label
       FROM students s
       LEFT JOIN departments d ON d.id = s.department_id
       LEFT JOIN semesters sem ON sem.id = s.semester_id
       WHERE s.id = ?`,
      [req.user.id]
    );

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const [stats, standing, subRow, spRow, recentUploads] = await Promise.all([
      db.queryOne(
        `SELECT
          (SELECT COUNT(*) FROM notes WHERE student_id = ?) AS uploads_count,
          (SELECT COUNT(*) FROM notes WHERE student_id = ? AND status = 'approved') AS approved_uploads_count,
          (SELECT COALESCE(SUM(download_count), 0) FROM notes WHERE student_id = ?) AS total_downloads_received,
          (SELECT COUNT(*) FROM bookmarks WHERE student_id = ?) AS bookmarks_count,
          (SELECT COUNT(*) FROM downloads WHERE student_id = ?) AS downloads_history_count,
          (SELECT COUNT(*) FROM reviews WHERE student_id = ?) AS reviews_count`,
        [student.id, student.id, student.id, student.id, student.id, student.id]
      ),
      getStudentStanding(student.id).catch(() => null),
      db.queryOne(
        'SELECT plan_code, billing_cycle, status, price_inr, updated_at FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
        [student.id, 'student']
      ).catch(() => null),
      db.queryOne(
        'SELECT biometric_enabled, platform_label, updated_at FROM security_passes WHERE user_id = ? AND user_role = ?',
        [student.id, 'student']
      ).catch(() => null),
      db.query(
        `SELECT n.id, n.title, n.file_type, n.status, n.download_count, n.created_at, sub.code AS subject_code
         FROM notes n
         LEFT JOIN subjects sub ON sub.id = n.subject_id
         WHERE n.student_id = ?
         ORDER BY n.created_at DESC
         LIMIT 6`,
        [student.id]
      ).catch(() => []),
    ]);

    const matchedPlan = PLAN_CATALOG.find((p) => p.code === (subRow?.plan_code || 'free')) || PLAN_CATALOG[0];

    return res.json({
      user: sanitizeStudent(student),
      stats: {
        uploadsCount: Number(stats?.uploads_count ?? stats?.uploadsCount ?? 0),
        approvedUploadsCount: Number(stats?.approved_uploads_count ?? 0),
        totalDownloadsReceived: Number(stats?.total_downloads_received ?? stats?.totalDownloadsReceived ?? 0),
        bookmarksCount: Number(stats?.bookmarks_count ?? stats?.bookmarksCount ?? 0),
        downloadsHistoryCount: Number(stats?.downloads_history_count ?? stats?.downloadsHistoryCount ?? 0),
        reviewsCount: Number(stats?.reviews_count ?? 0),
      },
      standing,
      subscription: {
        planCode: matchedPlan.code,
        planName: matchedPlan.name,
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
      recentUploads: (recentUploads || []).map((n) => ({
        id: n.id,
        title: n.title,
        fileType: n.file_type,
        status: n.status,
        downloadCount: Number(n.download_count ?? 0),
        subjectCode: n.subject_code || '',
        createdAt: n.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load profile' });
  }
}

async function updateProfile(req, res) {
  try {
    if (req.user.role !== 'student') {
      const { fullName } = req.body || {};
      const cleanName = sanitizeText(fullName, 120);
      if (!cleanName) {
        return res.status(400).json({ error: 'Full name is required' });
      }
      await db.execute('UPDATE admins SET full_name = ? WHERE id = ?', [cleanName, req.user.id]);
      return getProfile(req, res);
    }
    const { fullName, rollNumber, departmentId, semesterId, bio } = req.body || {};

    await db.execute(
      `UPDATE students
       SET full_name = COALESCE(?, full_name),
           roll_number = COALESCE(?, roll_number),
           department_id = ?,
           semester_id = ?,
           bio = COALESCE(?, bio)
       WHERE id = ?`,
      [
        fullName ? sanitizeText(fullName, 120) : null,
        rollNumber ? sanitizeText(rollNumber, 40) : null,
        departmentId ? Number(departmentId) : null,
        semesterId ? Number(semesterId) : null,
        bio !== undefined ? sanitizeText(bio, 500) : null,
        req.user.id,
      ]
    );

    return getProfile(req, res);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update profile' });
  }
}

async function getNotifications(req, res) {
  try {
    if (req.user.role !== 'student') {
      return res.json({ notifications: [] });
    }
    const rows = await db.query(
      'SELECT * FROM notifications WHERE student_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );
    return res.json({ notifications: rows });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch notifications' });
  }
}

async function markNotificationsRead(req, res) {
  try {
    if (req.user.role === 'student') {
      await db.execute('UPDATE notifications SET is_read = 1 WHERE student_id = ?', [req.user.id]);
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update notifications' });
  }
}

async function listExams(req, res) {
  try {
    const rows = await db.query(
      'SELECT * FROM exam_schedules WHERE student_id = ? ORDER BY is_completed ASC, exam_date ASC',
      [req.user.id]
    );
    return res.json({
      exams: rows.map((r) => ({
        id: r.id,
        subjectCode: r.subject_code || '',
        title: r.title,
        examDate: r.exam_date,
        isCompleted: Boolean(r.is_completed),
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load exam schedule' });
  }
}

async function createExam(req, res) {
  try {
    const { subjectCode, title, examDate } = req.body || {};
    const cleanTitle = sanitizeText(title, 160);
    const cleanDate = sanitizeText(examDate, 20);
    if (!cleanTitle || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({ error: 'Exam title and valid YYYY-MM-DD date are required' });
    }

    const result = await db.execute(
      'INSERT INTO exam_schedules (student_id, subject_code, title, exam_date) VALUES (?, ?, ?, ?)',
      [req.user.id, sanitizeText(subjectCode, 30).toUpperCase(), cleanTitle, cleanDate]
    );

    return res.status(201).json({
      exam: {
        id: result.insertId,
        subjectCode: sanitizeText(subjectCode, 30).toUpperCase(),
        title: cleanTitle,
        examDate: cleanDate,
        isCompleted: false,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to add exam' });
  }
}

async function toggleExam(req, res) {
  try {
    const examId = Number(req.params.id);
    const existing = await db.queryOne('SELECT id, is_completed FROM exam_schedules WHERE id = ? AND student_id = ?', [
      examId,
      req.user.id,
    ]);
    if (!existing) {
      return res.status(404).json({ error: 'Exam entry not found' });
    }
    const nextVal = existing.is_completed ? 0 : 1;
    await db.execute('UPDATE exam_schedules SET is_completed = ? WHERE id = ?', [nextVal, examId]);
    return res.json({ id: examId, isCompleted: Boolean(nextVal) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update exam' });
  }
}

async function deleteExam(req, res) {
  try {
    const examId = Number(req.params.id);
    await db.execute('DELETE FROM exam_schedules WHERE id = ? AND student_id = ?', [examId, req.user.id]);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete exam' });
  }
}

async function getSecurityPass(req, res) {
  try {
    const row = await db.queryOne(
      'SELECT biometric_enabled, platform_label, updated_at FROM security_passes WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
    );
    return res.json({
      enabled: Boolean(row),
      biometricEnabled: Boolean(row?.biometric_enabled),
      platformLabel: row?.platform_label || '',
      updatedAt: row?.updated_at || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load security pass status' });
  }
}

async function setupSecurityPass(req, res) {
  try {
    const { pin, biometricEnabled = false, platformLabel = '' } = req.body || {};
    const pinStr = String(pin || '').trim();
    if (!/^\d{4,8}$/.test(pinStr)) {
      return res.status(400).json({ error: 'Security Pass PIN must be 4 to 8 digits' });
    }

    const pinHash = await bcrypt.hash(pinStr, 12);
    const cleanPlatform = sanitizeText(platformLabel, 80);
    const existing = await db.queryOne(
      'SELECT id FROM security_passes WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
    );

    if (existing) {
      await db.execute(
        'UPDATE security_passes SET pin_hash = ?, biometric_enabled = ?, platform_label = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [pinHash, biometricEnabled ? 1 : 0, cleanPlatform, existing.id]
      );
    } else {
      await db.execute(
        'INSERT INTO security_passes (user_id, user_role, pin_hash, biometric_enabled, platform_label) VALUES (?, ?, ?, ?, ?)',
        [req.user.id, req.user.role, pinHash, biometricEnabled ? 1 : 0, cleanPlatform]
      );
    }

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'SECURITY_PASS_ENABLED',
      details: `Biometric:${Boolean(biometricEnabled)} Platform:${cleanPlatform || 'web'}`,
      ipAddress: req.ip,
    });

    return res.json({
      enabled: true,
      biometricEnabled: Boolean(biometricEnabled),
      platformLabel: cleanPlatform,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to save security pass' });
  }
}

async function verifySecurityPass(req, res) {
  try {
    const { pin } = req.body || {};
    const row = await db.queryOne(
      'SELECT pin_hash FROM security_passes WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
    );
    if (!row) {
      return res.status(404).json({ error: 'No security pass configured for this account' });
    }

    const valid = await bcrypt.compare(String(pin || '').trim(), row.pin_hash);
    if (!valid) {
      await logAudit({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'SECURITY_PASS_FAILED',
        details: 'Incorrect Security Pass PIN',
        ipAddress: req.ip,
      });
      return res.status(401).json({ error: 'Incorrect Security Pass PIN' });
    }

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'SECURITY_PASS_VERIFIED',
      ipAddress: req.ip,
    });
    return res.json({ verified: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Security pass verification failed' });
  }
}

async function disableSecurityPass(req, res) {
  try {
    await db.execute('DELETE FROM security_passes WHERE user_id = ? AND user_role = ?', [
      req.user.id,
      req.user.role,
    ]);
    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'SECURITY_PASS_DISABLED',
      ipAddress: req.ip,
    });
    return res.json({ enabled: false });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to disable security pass' });
  }
}

const PLAN_CATALOG = [
  {
    code: 'free',
    name: 'Free Starter',
    tagline: 'Everything students need to browse, share, and revise.',
    monthlyPrice: 0,
    yearlyPrice: 0,
    badge: 'Free Forever',
    accent: 'slate',
    limits: {
      uploads: 'Up to 5 uploads / month',
      folders: '3 Study Folders',
      aiStudio: 'Standard summaries & flashcards',
      storage: 'Local / Community library',
    },
    features: [
      'Browse, search & download verified notes',
      'Inline PDF preview & SHA-256 integrity checks',
      '3 personal Study Folders & Exam Countdown',
      'Community Q&A, Leaderboard & Note Requests',
      'Offline Formula Hub, Pomodoro Timer & SGPA Calculator',
      'Standard AI Study Studio summaries & MCQs',
    ],
  },
  {
    code: 'pro',
    name: 'Pro Student',
    tagline: 'Built for exam toppers who want unlimited study power.',
    monthlyPrice: 149,
    yearlyPrice: 1199,
    badge: 'Most Popular',
    accent: 'indigo',
    limits: {
      uploads: 'Unlimited uploads',
      folders: 'Unlimited Study Folders',
      aiStudio: 'Priority AI Studio + timed quizzes',
      storage: 'AWS S3 / Cloud backup ready',
    },
    features: [
      'Everything in Free Starter',
      'Unlimited note uploads & Study Folders',
      'Priority moderation queue for faster approval',
      'Full AI Study Studio (flashcards & timed quizzes)',
      'Verified Pro badge on profile & leaderboard',
      'App Security Pass (PIN + Windows Hello / Face ID)',
      'One-click academic citation & share links',
    ],
  },
  {
    code: 'campus',
    name: 'Campus Plus',
    tagline: 'For study clubs, departments, and college faculty teams.',
    monthlyPrice: 499,
    yearlyPrice: 3999,
    badge: 'Best for Teams',
    accent: 'emerald',
    limits: {
      uploads: 'Unlimited team uploads',
      folders: 'Shared department collections',
      aiStudio: 'Unlimited AI assistant usage',
      storage: 'Dedicated cloud S3 bucket config',
    },
    features: [
      'Everything in Pro Student',
      'Up to 25 student / faculty seats per group',
      'Admin Analytics & CSV Audit Log exports',
      'Custom department & subject taxonomy management',
      'Dedicated campus leaderboard & moderation reports',
      'Priority email & deployment support',
    ],
  },
];

function isRazorpayLive() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

async function listPlans(_req, res) {
  return res.json({
    plans: PLAN_CATALOG,
    currency: 'INR',
    razorpay: {
      enabled: true,
      mode: isRazorpayLive() ? 'live' : 'sandbox',
      keyId: isRazorpayLive() ? env.razorpayKeyId : null,
    },
  });
}

async function upsertUserSubscription(userId, userRole, plan, cycle, priceInr) {
  const existing = await db.queryOne(
    'SELECT id FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
    [userId, userRole]
  );

  if (existing) {
    await db.execute(
      `UPDATE user_subscriptions
       SET plan_code = ?, billing_cycle = ?, status = 'active', price_inr = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [plan.code, cycle, priceInr, existing.id]
    );
  } else {
    await db.execute(
      `INSERT INTO user_subscriptions (user_id, user_role, plan_code, billing_cycle, status, price_inr)
       VALUES (?, ?, ?, ?, 'active', ?)`,
      [userId, userRole, plan.code, cycle, priceInr]
    );
  }
}

async function hasVerifiedPaymentForPlan(userId, userRole, planCode, billingCycle = null) {
  if (!planCode || planCode === 'free') return true;
  if (billingCycle) {
    const row = await db.queryOne(
      `SELECT id FROM payment_orders
       WHERE user_id = ? AND user_role = ? AND plan_code = ? AND billing_cycle = ? AND status = 'paid'
       ORDER BY id DESC LIMIT 1`,
      [userId, userRole, planCode, billingCycle]
    );
    return Boolean(row);
  }
  const row = await db.queryOne(
    `SELECT id FROM payment_orders
     WHERE user_id = ? AND user_role = ? AND plan_code = ? AND status = 'paid'
     ORDER BY id DESC LIMIT 1`,
    [userId, userRole, planCode]
  );
  return Boolean(row);
}

async function ensureHoldNotification(studentId, planName, requiredAmountInr) {
  const existing = await db.queryOne(
    `SELECT id FROM notifications
     WHERE student_id = ? AND title = ? AND is_read = 0 LIMIT 1`,
    [studentId, 'Payment Required: Plan On Hold']
  );
  if (existing) return;
  await db.execute(
    `INSERT INTO notifications (student_id, title, message, type, is_read)
     VALUES (?, ?, ?, 'system', 0)`,
    [
      studentId,
      'Payment Required: Plan On Hold',
      `Your ${planName} plan is currently on hold because no verified Razorpay payment was found. Please complete the ₹${requiredAmountInr} payment under Plans to restore full access.`,
    ]
  );
}

async function enforceUnpaidSubscriptionHolds() {
  try {
    const rows = await db.query(
      `SELECT id, user_id, user_role, plan_code, billing_cycle, status, price_inr
       FROM user_subscriptions
       WHERE plan_code <> 'free'`
    );
    let heldCount = 0;
    for (const row of rows) {
      const paid = await hasVerifiedPaymentForPlan(row.user_id, row.user_role, row.plan_code);
      if (!paid) {
        if (row.status !== 'payment_hold') {
          await db.execute(
            `UPDATE user_subscriptions SET status = 'payment_hold', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [row.id]
          );
        }
        if (row.user_role === 'student') {
          const plan = PLAN_CATALOG.find((p) => p.code === row.plan_code) || PLAN_CATALOG[0];
          const amount = Number(row.price_inr) || (row.billing_cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice);
          await ensureHoldNotification(row.user_id, plan.name, amount);
        }
        heldCount += 1;
      }
    }
    return heldCount;
  } catch (err) {
    console.error('enforceUnpaidSubscriptionHolds warning:', err.message);
    return 0;
  }
}

async function createRazorpayOrderRecord({ userId, userRole, guestEmail = null, plan, cycle, amountInr }) {
  const amountPaise = amountInr * 100;
  const receipt = `cn_${userId}_${Date.now()}`.slice(0, 40);
  const registrationToken = userRole === 'guest' ? crypto.randomBytes(20).toString('hex') : null;

  if (isRazorpayLive()) {
    const authHeader = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          userId: String(userId),
          userRole,
          email: guestEmail || '',
          planCode: plan.code,
          billingCycle: cycle,
        },
      }),
    });
    const orderData = await rzpRes.json().catch(() => null);
    if (!rzpRes.ok || !orderData?.id) {
      const error = new Error(
        orderData?.error?.description || 'Could not create Razorpay order. Verify Razorpay API keys.'
      );
      error.statusCode = 502;
      throw error;
    }

    await db.execute(
      `INSERT INTO payment_orders (user_id, user_role, guest_email, registration_token, registration_used, plan_code, billing_cycle, amount_inr, currency, provider, mode, razorpay_order_id, status)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'INR', 'razorpay', 'live', ?, 'created')`,
      [userId, userRole, guestEmail, registrationToken, plan.code, cycle, amountInr, orderData.id]
    );

    return {
      mode: 'live',
      keyId: env.razorpayKeyId,
      orderId: orderData.id,
      amount: amountPaise,
      amountInr,
      currency: 'INR',
      planCode: plan.code,
      planName: plan.name,
      billingCycle: cycle,
      registrationToken,
    };
  }

  const sandboxOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
  await db.execute(
    `INSERT INTO payment_orders (user_id, user_role, guest_email, registration_token, registration_used, plan_code, billing_cycle, amount_inr, currency, provider, mode, razorpay_order_id, status)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'INR', 'razorpay', 'sandbox', ?, 'created')`,
    [userId, userRole, guestEmail, registrationToken, plan.code, cycle, amountInr, sandboxOrderId]
  );

  return {
    mode: 'sandbox',
    keyId: null,
    orderId: sandboxOrderId,
    amount: amountPaise,
    amountInr,
    currency: 'INR',
    planCode: plan.code,
    planName: plan.name,
    billingCycle: cycle,
    registrationToken,
    sandboxHint: 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Render env vars to process live Razorpay payments.',
  };
}

async function createGuestRazorpayOrder(req, res) {
  try {
    const { planCode, billingCycle = 'monthly', email } = req.body || {};
    const plan = PLAN_CATALOG.find((p) => p.code === String(planCode || '').toLowerCase());
    if (!plan || plan.code === 'free') {
      return res.status(400).json({ error: 'Select a paid plan (pro or campus) for Razorpay checkout.' });
    }
    const normalizedEmail = email ? String(email).trim().toLowerCase() : null;
    if (normalizedEmail && !isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid college email address.' });
    }
    if (normalizedEmail) {
      const existingStudent = await db.queryOne('SELECT id FROM students WHERE email = ?', [normalizedEmail]);
      if (existingStudent) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please Sign In to manage or upgrade your plan.',
        });
      }
    }

    const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const amountInr = cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    const order = await createRazorpayOrderRecord({
      userId: 0,
      userRole: 'guest',
      guestEmail: normalizedEmail,
      plan,
      cycle,
      amountInr,
    });

    return res.status(201).json(order);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Failed to initialize Razorpay order' });
  }
}

async function verifyGuestRazorpayPayment(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, sandboxApprove } = req.body || {};
    if (!razorpay_order_id) {
      return res.status(400).json({ error: 'razorpay_order_id is required' });
    }

    const order = await db.queryOne(
      "SELECT * FROM payment_orders WHERE razorpay_order_id = ? AND user_role = 'guest'",
      [String(razorpay_order_id)]
    );
    if (!order) {
      return res.status(404).json({ error: 'Guest payment order not found' });
    }

    if (order.status === 'paid' && Number(order.registration_used) === 0) {
      return res.json({
        verified: true,
        alreadyPaid: true,
        paymentOrderId: order.razorpay_order_id,
        paymentToken: order.registration_token,
        planCode: order.plan_code,
        billingCycle: order.billing_cycle,
        amountInr: Number(order.amount_inr),
        email: order.guest_email || '',
        message: 'Payment already verified. Proceed to create your account.',
      });
    }
    if (order.status === 'paid' && Number(order.registration_used) === 1) {
      return res.status(409).json({ error: 'This payment has already been used to create an account.' });
    }

    let verifiedPaymentId = razorpay_payment_id ? String(razorpay_payment_id) : '';
    let verifiedSignature = razorpay_signature ? String(razorpay_signature) : '';

    if (order.mode === 'live') {
      if (!verifiedPaymentId || !verifiedSignature || !isRazorpayLive()) {
        return res.status(400).json({ error: 'Missing Razorpay payment ID or signature' });
      }
      const expected = crypto
        .createHmac('sha256', env.razorpayKeySecret)
        .update(`${order.razorpay_order_id}|${verifiedPaymentId}`)
        .digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf8');
      const givenBuf = Buffer.from(verifiedSignature, 'utf8');
      if (expectedBuf.length !== givenBuf.length || !crypto.timingSafeEqual(expectedBuf, givenBuf)) {
        await db.execute("UPDATE payment_orders SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
          order.id,
        ]);
        return res.status(400).json({ error: 'Razorpay signature verification failed' });
      }
    } else {
      if (!sandboxApprove) {
        return res.status(400).json({ error: 'Sandbox payment was not approved' });
      }
      verifiedPaymentId = verifiedPaymentId || `pay_test_${crypto.randomBytes(6).toString('hex')}`;
      verifiedSignature = 'sandbox_verified';
    }

    await db.execute(
      `UPDATE payment_orders
       SET status = 'paid', razorpay_payment_id = ?, razorpay_signature = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [verifiedPaymentId, verifiedSignature, order.id]
    );

    await logAudit({
      actorEmail: order.guest_email || 'guest',
      actorRole: 'guest',
      action: 'RAZORPAY_GUEST_PAYMENT_VERIFIED',
      details: `${order.plan_code.toUpperCase()} (${order.billing_cycle}, INR ${order.amount_inr}, ${order.mode}) order=${order.razorpay_order_id}`,
      ipAddress: req.ip,
    });

    return res.json({
      verified: true,
      mode: order.mode,
      paymentId: verifiedPaymentId,
      paymentOrderId: order.razorpay_order_id,
      paymentToken: order.registration_token,
      planCode: order.plan_code,
      billingCycle: order.billing_cycle,
      amountInr: Number(order.amount_inr),
      email: order.guest_email || '',
      message: 'Payment verified! Now complete your student registration to activate your account.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Guest payment verification failed' });
  }
}

async function createRazorpayOrder(req, res) {
  try {
    const { planCode, billingCycle = 'monthly' } = req.body || {};
    const plan = PLAN_CATALOG.find((p) => p.code === String(planCode || '').toLowerCase());
    if (!plan || plan.code === 'free') {
      return res.status(400).json({ error: 'Select a paid plan (pro or campus) for Razorpay checkout.' });
    }
    const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const amountInr = cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;

    // Step 4 & 5: Prevent duplicate payments if already paid & active for this plan/cycle
    const alreadyPaid = await hasVerifiedPaymentForPlan(req.user.id, req.user.role, plan.code, cycle);
    const currentSub = await db.queryOne(
      'SELECT plan_code, billing_cycle, status FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
    );
    if (
      alreadyPaid &&
      currentSub?.plan_code === plan.code &&
      currentSub?.billing_cycle === cycle &&
      currentSub?.status === 'active'
    ) {
      return res.status(409).json({
        error: `You already have an active verified payment for ${plan.name} (${cycle}). No need to pay again.`,
        code: 'ALREADY_PAID',
      });
    }

    const order = await createRazorpayOrderRecord({
      userId: req.user.id,
      userRole: req.user.role,
      guestEmail: req.user.email,
      plan,
      cycle,
      amountInr,
    });

    return res.status(201).json(order);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Failed to initialize Razorpay order' });
  }
}

async function verifyRazorpayPayment(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, sandboxApprove } = req.body || {};
    if (!razorpay_order_id) {
      return res.status(400).json({ error: 'razorpay_order_id is required' });
    }

    const order = await db.queryOne(
      'SELECT * FROM payment_orders WHERE razorpay_order_id = ? AND user_id = ? AND user_role = ?',
      [String(razorpay_order_id), req.user.id, req.user.role]
    );
    if (!order) {
      return res.status(404).json({ error: 'Payment order not found' });
    }

    const plan = PLAN_CATALOG.find((p) => p.code === order.plan_code) || PLAN_CATALOG[0];

    // Prevent duplicate plan activation / double-verify
    if (order.status === 'paid') {
      return res.status(409).json({
        error: 'This payment has already been verified and activated.',
        code: 'ALREADY_VERIFIED',
      });
    }

    let verifiedPaymentId = razorpay_payment_id ? String(razorpay_payment_id) : '';
    let verifiedSignature = razorpay_signature ? String(razorpay_signature) : '';

    if (order.mode === 'live') {
      if (!verifiedPaymentId || !verifiedSignature || !isRazorpayLive()) {
        return res.status(400).json({ error: 'Missing Razorpay payment ID or signature' });
      }
      const expected = crypto
        .createHmac('sha256', env.razorpayKeySecret)
        .update(`${order.razorpay_order_id}|${verifiedPaymentId}`)
        .digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf8');
      const givenBuf = Buffer.from(verifiedSignature, 'utf8');
      if (expectedBuf.length !== givenBuf.length || !crypto.timingSafeEqual(expectedBuf, givenBuf)) {
        await db.execute(
          `UPDATE payment_orders SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [order.id]
        );
        return res.status(400).json({ error: 'Razorpay signature verification failed' });
      }
    } else {
      if (!sandboxApprove) {
        return res.status(400).json({ error: 'Sandbox payment was not approved' });
      }
      verifiedPaymentId = verifiedPaymentId || `pay_test_${crypto.randomBytes(6).toString('hex')}`;
      verifiedSignature = 'sandbox_verified';
    }

    await db.execute(
      `UPDATE payment_orders
       SET status = 'paid', razorpay_payment_id = ?, razorpay_signature = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [verifiedPaymentId, verifiedSignature, order.id]
    );

    await upsertUserSubscription(req.user.id, req.user.role, plan, order.billing_cycle, Number(order.amount_inr));

    // Mark any payment-hold notifications as read after verified payment
    if (req.user.role === 'student') {
      await db.execute(
        `UPDATE notifications SET is_read = 1 WHERE student_id = ? AND title = ?`,
        [req.user.id, 'Payment Required: Plan On Hold']
      );
    }

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'RAZORPAY_PAYMENT_VERIFIED',
      details: `${plan.code.toUpperCase()} (${order.billing_cycle}, INR ${order.amount_inr}, ${order.mode}) order=${order.razorpay_order_id} payment=${verifiedPaymentId}`,
      ipAddress: req.ip,
    });

    return res.json({
      verified: true,
      mode: order.mode,
      message: `Payment verified! ${plan.name} (${order.billing_cycle}) is now active.`,
      paymentId: verifiedPaymentId,
      subscription: {
        planCode: plan.code,
        planName: plan.name,
        billingCycle: order.billing_cycle,
        status: 'active',
        paymentVerified: true,
        onHold: false,
        priceInr: Number(order.amount_inr),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Payment verification failed' });
  }
}

async function listPayments(req, res) {
  try {
    const rows = await db.query(
      `SELECT id, plan_code, billing_cycle, amount_inr, currency, provider, mode, razorpay_order_id, razorpay_payment_id, status, created_at
       FROM payment_orders
       WHERE user_id = ? AND user_role = ?
       ORDER BY id DESC
       LIMIT 25`,
      [req.user.id, req.user.role]
    );
    return res.json({ payments: rows });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load payment history' });
  }
}

async function getSubscription(req, res) {
  try {
    const row = await db.queryOne(
      'SELECT id, plan_code, billing_cycle, status, price_inr, started_at, updated_at FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
    );
    const planCode = row?.plan_code || 'free';
    const plan = PLAN_CATALOG.find((p) => p.code === planCode) || PLAN_CATALOG[0];
    const billingCycle = row?.billing_cycle || 'monthly';
    const requiredAmountInr =
      plan.code === 'free' ? 0 : billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;

    let paymentVerified = true;
    let status = row?.status || 'active';

    if (plan.code !== 'free') {
      paymentVerified = await hasVerifiedPaymentForPlan(req.user.id, req.user.role, plan.code);
      if (!paymentVerified) {
        status = 'payment_hold';
        if (row && row.status !== 'payment_hold') {
          await db.execute(
            `UPDATE user_subscriptions SET status = 'payment_hold', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [row.id]
          );
        }
        if (req.user.role === 'student') {
          await ensureHoldNotification(req.user.id, plan.name, requiredAmountInr);
        }
      } else if (status === 'payment_hold') {
        status = 'active';
        if (row) {
          await db.execute(
            `UPDATE user_subscriptions SET status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [row.id]
          );
        }
      }
    }

    return res.json({
      subscription: {
        planCode: plan.code,
        planName: plan.name,
        billingCycle,
        status,
        paymentVerified,
        onHold: status === 'payment_hold',
        requiredAmountInr,
        priceInr: Number(row?.price_inr ?? 0),
        startedAt: row?.started_at || null,
        updatedAt: row?.updated_at || null,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load subscription' });
  }
}

async function updateSubscription(req, res) {
  try {
    const { planCode, billingCycle = 'monthly' } = req.body || {};
    const plan = PLAN_CATALOG.find((p) => p.code === String(planCode || '').toLowerCase());
    if (!plan) {
      return res.status(400).json({ error: 'Invalid plan selected. Choose free, pro, or campus.' });
    }
    const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const priceInr = cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;

    // Paid plans must go through verified Razorpay Checkout (prevents unpaid upgrades!)
    if (plan.code !== 'free') {
      const alreadyPaid = await hasVerifiedPaymentForPlan(req.user.id, req.user.role, plan.code, cycle);
      if (!alreadyPaid) {
        return res.status(402).json({
          error: `Verified Razorpay payment of ₹${priceInr} is required to activate ${plan.name} (${cycle}).`,
          code: 'PAYMENT_REQUIRED',
          requiredAmountInr: priceInr,
        });
      }
    }

    await upsertUserSubscription(req.user.id, req.user.role, plan, cycle, priceInr);

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'PLAN_UPDATED',
      details: `Switched to ${plan.code.toUpperCase()} (${cycle}, INR ${priceInr})`,
      ipAddress: req.ip,
    });

    return res.json({
      message: `Switched to ${plan.name} (${cycle}) plan!`,
      subscription: {
        planCode: plan.code,
        planName: plan.name,
        billingCycle: cycle,
        status: 'active',
        paymentVerified: true,
        onHold: false,
        priceInr,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update subscription plan' });
  }
}

async function forgotPassword(req, res) {
  try {
    const normalizedEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid college email address' });
    }

    const student = await db.queryOne('SELECT id, email FROM students WHERE email = ?', [normalizedEmail]);
    if (!student) {
      return res.status(404).json({
        error: 'No student account found with that email. Use Join Now to create a free account.',
      });
    }

    const resetToken = String(crypto.randomInt(100000, 999999));
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

    await db.execute(
      'INSERT INTO password_resets (email, token_hash, expires_at, used) VALUES (?, ?, ?, 0)',
      [normalizedEmail, tokenHash, expiresAt]
    );

    await logAudit({
      actorEmail: normalizedEmail,
      actorRole: 'student',
      action: 'PASSWORD_RESET_REQUESTED',
      ipAddress: req.ip,
    });

    return res.json({
      message: 'A 6-digit password reset code has been generated (valid for 15 minutes).',
      resetCode: resetToken,
      expiresInMinutes: 15,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not start password reset' });
  }
}

async function resetPassword(req, res) {
  try {
    const normalizedEmail = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!normalizedEmail || !code || !newPassword) {
      return res.status(400).json({ error: 'Email, reset code, and new password are required' });
    }

    const pwError = validatePasswordStrength(newPassword);
    if (pwError) {
      return res.status(400).json({ error: pwError });
    }

    const tokenHash = crypto.createHash('sha256').update(code).digest('hex');
    const resetRow = await db.queryOne(
      `SELECT id, expires_at, used
       FROM password_resets
       WHERE email = ? AND token_hash = ?
       ORDER BY id DESC
       LIMIT 1`,
      [normalizedEmail, tokenHash]
    );

    if (!resetRow || resetRow.used) {
      return res.status(400).json({ error: 'Invalid or already used reset code' });
    }
    if (Number(resetRow.expires_at) < Date.now()) {
      return res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    }

    const student = await db.queryOne('SELECT id FROM students WHERE email = ?', [normalizedEmail]);
    if (!student) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await db.execute('UPDATE students SET password_hash = ? WHERE id = ?', [newHash, student.id]);
    await db.execute('UPDATE password_resets SET used = 1 WHERE id = ?', [resetRow.id]);
    clearFailedLogin(normalizedEmail);

    await logAudit({
      actorEmail: normalizedEmail,
      actorRole: 'student',
      action: 'PASSWORD_RESET_COMPLETED',
      targetType: 'student',
      targetId: student.id,
      ipAddress: req.ip,
    });

    return res.json({
      message: 'Password reset successfully! You can now sign in with your new password.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Password reset failed' });
  }
}

async function getSettingValue(key) {
  const row = await db.queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [key]);
  return row ? row.setting_value : null;
}

async function setSettingValue(key, value) {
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

const ADMIN_SIGNUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const ADMIN_SIGNUP_REOPEN_AT_MS = Date.parse('2027-01-04T18:30:00.000Z'); // 5/1/2027 00:00 IST
const ADMIN_SIGNUP_REOPEN_LABEL = '5/1/2027';

async function getAdminSignupWindowState() {
  const now = Date.now();
  const lockedUntilRaw = await getSettingValue('admin_signup_locked_until');
  const windowEndsRaw = await getSettingValue('admin_signup_window_ends_at');
  const reasonRaw = await getSettingValue('admin_signup_lock_reason');

  const lockedUntil = lockedUntilRaw ? Number(lockedUntilRaw) : 0;

  // If currently locked until 5/1/2027
  if (lockedUntil > 0 && now < lockedUntil) {
    return {
      isOpen: false,
      remainingSeconds: 0,
      windowEndsAt: windowEndsRaw ? Number(windowEndsRaw) : null,
      lockedUntil,
      reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
      reason: reasonRaw || `Admin account creation is closed until ${ADMIN_SIGNUP_REOPEN_LABEL}.`,
    };
  }

  // If we have not initialized the 5-minute window yet (or a real lock expired on/after 5/1/27)
  if (!windowEndsRaw || (lockedUntil > 0 && now >= lockedUntil)) {
    const endsAt = now + ADMIN_SIGNUP_WINDOW_MS;
    await setSettingValue('admin_signup_window_ends_at', String(endsAt));
    await setSettingValue('admin_signup_locked_until', '0');
    await setSettingValue('admin_signup_lock_reason', '');
    return {
      isOpen: true,
      remainingSeconds: Math.ceil(ADMIN_SIGNUP_WINDOW_MS / 1000),
      windowEndsAt: endsAt,
      lockedUntil: null,
      reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
      reason: '',
    };
  }

  const endsAt = Number(windowEndsRaw);
  if (now < endsAt) {
    return {
      isOpen: true,
      remainingSeconds: Math.max(0, Math.ceil((endsAt - now) / 1000)),
      windowEndsAt: endsAt,
      lockedUntil: null,
      reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
      reason: '',
    };
  }

  // Window expired after 5 minutes -> lock until 5/1/2027
  const lockUntil = Math.max(ADMIN_SIGNUP_REOPEN_AT_MS, now + 1000);
  const lockReason = `The 5-minute admin account creation window has closed. Reopens on ${ADMIN_SIGNUP_REOPEN_LABEL}.`;
  await setSettingValue('admin_signup_locked_until', String(lockUntil));
  await setSettingValue('admin_signup_lock_reason', lockReason);

  return {
    isOpen: false,
    remainingSeconds: 0,
    windowEndsAt: endsAt,
    lockedUntil: lockUntil,
    reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
    reason: lockReason,
  };
}

async function getAdminSignupStatus(_req, res) {
  try {
    const status = await getAdminSignupWindowState();
    return res.json({ adminSignup: status });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to check admin signup status' });
  }
}

async function registerAdmin(req, res) {
  try {
    const windowState = await getAdminSignupWindowState();
    if (!windowState.isOpen) {
      return res.status(403).json({
        error: windowState.reason || `Admin account creation is closed until ${ADMIN_SIGNUP_REOPEN_LABEL}.`,
        code: 'ADMIN_SIGNUP_LOCKED',
        lockedUntil: windowState.lockedUntil,
        reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
      });
    }

    const { fullName, email, password } = req.body || {};
    const cleanName = sanitizeText(fullName, 120);
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!cleanName || !normalizedEmail || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required' });
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      return res.status(400).json({ error: pwError });
    }

    const existingAdmin = await db.queryOne('SELECT id FROM admins WHERE email = ?', [normalizedEmail]);
    if (existingAdmin) {
      return res.status(409).json({ error: 'An admin account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await db.execute(
      `INSERT INTO admins (full_name, email, password_hash, role) VALUES (?, ?, ?, 'moderator')`,
      [cleanName, normalizedEmail, passwordHash]
    );

    const admin = await db.queryOne('SELECT id, full_name, email, role FROM admins WHERE id = ?', [result.insertId]);

    // Immediately lock admin account creation until 5/1/2027 after creation
    const lockUntil = Math.max(ADMIN_SIGNUP_REOPEN_AT_MS, Date.now() + 1000);
    const lockReason = `An admin account was created during this window. Admin signup is locked until ${ADMIN_SIGNUP_REOPEN_LABEL}.`;
    await setSettingValue('admin_signup_locked_until', String(lockUntil));
    await setSettingValue('admin_signup_lock_reason', lockReason);

    const token = signToken({ id: admin.id, email: admin.email, role: admin.role || 'moderator' });

    await logAudit({
      actorEmail: admin.email,
      actorRole: admin.role || 'moderator',
      action: 'ADMIN_REGISTER',
      targetType: 'admin',
      targetId: admin.id,
      details: `Created admin account inside 5-min window; locked until ${ADMIN_SIGNUP_REOPEN_LABEL}`,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      token,
      user: {
        id: admin.id,
        fullName: admin.full_name,
        email: admin.email,
        role: admin.role || 'moderator',
        isAdmin: true,
      },
      adminSignup: {
        isOpen: false,
        remainingSeconds: 0,
        lockedUntil: lockUntil,
        reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
        reason: lockReason,
      },
    });
  } catch (err) {
    if (err?.code === '23505' || err?.code === 'ER_DUP_ENTRY' || /UNIQUE constraint/i.test(err?.message || '')) {
      return res.status(409).json({ error: 'An admin account with this email already exists' });
    }
    return res.status(500).json({ error: err.message || 'Admin registration failed' });
  }
}

async function getStanding(req, res) {
  try {
    const standing = await getStudentStanding(req.user.id);
    return res.json({ standing });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load account standing' });
  }
}

async function extendAdminSignupWindow({ minutes = 66, actorEmail = 'admin', actorRole = 'admin', ipAddress = '' } = {}) {
  const durationMin = Math.max(5, Math.min(120, Number(minutes) || 66));
  const endsAt = Date.now() + durationMin * 60 * 1000;
  await setSettingValue('admin_signup_window_ends_at', String(endsAt));
  await setSettingValue('admin_signup_locked_until', '0');
  await setSettingValue('admin_signup_lock_reason', '');
  await logAudit({
    actorEmail,
    actorRole,
    action: 'ADMIN_SIGNUP_WINDOW_EXTENDED',
    targetType: 'system',
    details: `Admin registration window opened/extended for ${durationMin} minutes`,
    ipAddress,
  });
  return {
    isOpen: true,
    remainingSeconds: durationMin * 60,
    windowEndsAt: endsAt,
    lockedUntil: null,
    reopenDateLabel: ADMIN_SIGNUP_REOPEN_LABEL,
    reason: '',
  };
}

async function handleRazorpayWebhook(req, res) {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '').trim();
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const secret = env.razorpayWebhookSecret || env.razorpayKeySecret;

    if (!secret) {
      return res.status(503).json({
        error: 'Razorpay webhook secret is not configured on this server.',
        code: 'WEBHOOK_NOT_CONFIGURED',
      });
    }
    if (!signature) {
      return res.status(400).json({ error: 'Missing X-Razorpay-Signature header' });
    }

    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const expectedBuf = Buffer.from(expected, 'utf8');
    const givenBuf = Buffer.from(signature, 'utf8');
    if (expectedBuf.length !== givenBuf.length || !crypto.timingSafeEqual(expectedBuf, givenBuf)) {
      await logAudit({
        actorEmail: 'razorpay-webhook',
        actorRole: 'system',
        action: 'RAZORPAY_WEBHOOK_INVALID_SIGNATURE',
        details: 'Rejected webhook with invalid HMAC-SHA256 signature',
        ipAddress: req.ip,
      });
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }

    const eventType = String(req.body?.event || '');
    const paymentEntity = req.body?.payload?.payment?.entity || {};
    const orderEntity = req.body?.payload?.order?.entity || {};
    const razorpayOrderId = paymentEntity.order_id || orderEntity.id || '';
    const razorpayPaymentId = paymentEntity.id || '';

    if (!razorpayOrderId) {
      return res.json({ received: true, ignored: true, reason: 'No order_id in payload' });
    }

    const order = await db.queryOne('SELECT * FROM payment_orders WHERE razorpay_order_id = ?', [
      String(razorpayOrderId),
    ]);
    if (!order) {
      return res.json({ received: true, ignored: true, reason: 'Order not tracked locally' });
    }

    // Idempotency: ignore already-settled paid orders
    if (order.status === 'paid') {
      return res.json({ received: true, idempotent: true, status: 'paid' });
    }

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      await db.execute(
        `UPDATE payment_orders
         SET status = 'paid',
             razorpay_payment_id = COALESCE(NULLIF(?, ''), razorpay_payment_id),
             razorpay_signature = 'webhook_verified',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [razorpayPaymentId, order.id]
      );

      if (Number(order.user_id) > 0 && order.user_role === 'student') {
        const plan = PLAN_CATALOG.find((p) => p.code === order.plan_code) || PLAN_CATALOG[0];
        await upsertUserSubscription(order.user_id, 'student', plan, order.billing_cycle, Number(order.amount_inr));
        await db.execute(
          `UPDATE notifications SET is_read = 1 WHERE student_id = ? AND title = ?`,
          [order.user_id, 'Payment Required: Plan On Hold']
        );
      }

      await logAudit({
        actorEmail: order.guest_email || `user:${order.user_id}`,
        actorRole: 'system',
        action: 'RAZORPAY_WEBHOOK_PAID',
        details: `${eventType} order=${razorpayOrderId} payment=${razorpayPaymentId || 'n/a'}`,
        ipAddress: req.ip,
      });
      return res.json({ received: true, processed: true, status: 'paid' });
    }

    if (eventType === 'payment.failed') {
      await db.execute(
        `UPDATE payment_orders SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [order.id]
      );
      await logAudit({
        actorEmail: order.guest_email || `user:${order.user_id}`,
        actorRole: 'system',
        action: 'RAZORPAY_WEBHOOK_FAILED',
        details: `payment.failed order=${razorpayOrderId}`,
        ipAddress: req.ip,
      });
      return res.json({ received: true, processed: true, status: 'failed' });
    }

    return res.json({ received: true, ignored: true, event: eventType });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Webhook processing failed' });
  }
}

module.exports = {
  register,
  registerAdmin,
  getAdminSignupStatus,
  extendAdminSignupWindow,
  login,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  getStanding,
  getProfile,
  updateProfile,
  getNotifications,
  markNotificationsRead,
  listExams,
  createExam,
  toggleExam,
  deleteExam,
  getSecurityPass,
  setupSecurityPass,
  verifySecurityPass,
  disableSecurityPass,
  listPlans,
  getSubscription,
  updateSubscription,
  createRazorpayOrder,
  verifyRazorpayPayment,
  createGuestRazorpayOrder,
  verifyGuestRazorpayPayment,
  handleRazorpayWebhook,
  enforceUnpaidSubscriptionHolds,
  listPayments,
};

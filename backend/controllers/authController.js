const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const db = require('../config/db');
const { signToken, revokeToken } = require('../middleware/auth');
const { sanitizeText, isValidEmail, validatePasswordStrength } = require('../middleware/validate');
const { logAudit } = require('../services/auditService');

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
    const { fullName, email, password, rollNumber, departmentId, semesterId, bio } = req.body || {};

    const cleanName = sanitizeText(fullName, 120);
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!cleanName || !normalizedEmail || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required' });
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid college email address' });
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      return res.status(400).json({ error: pwError });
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

    // Ensure every new account starts with an active Free Starter subscription row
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

    const token = signToken({ id: student.id, email: student.email, role: 'student' });

    await logAudit({
      actorEmail: student.email,
      actorRole: 'student',
      action: 'STUDENT_REGISTER',
      targetType: 'student',
      targetId: student.id,
      details: `Registered student account (${cleanRoll || 'no roll'})`,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      token,
      user: sanitizeStudent(student),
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
      return res.json({
        user: {
          id: admin.id,
          fullName: admin.full_name,
          email: admin.email,
          role: admin.role,
          isAdmin: true,
          createdAt: admin.created_at,
        },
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

    const stats = await db.queryOne(
      `SELECT
        (SELECT COUNT(*) FROM notes WHERE student_id = ?) AS uploadsCount,
        (SELECT COALESCE(SUM(download_count), 0) FROM notes WHERE student_id = ?) AS totalDownloadsReceived,
        (SELECT COUNT(*) FROM bookmarks WHERE student_id = ?) AS bookmarksCount,
        (SELECT COUNT(*) FROM downloads WHERE student_id = ?) AS downloadsHistoryCount`,
      [student.id, student.id, student.id, student.id]
    );

    return res.json({
      user: sanitizeStudent(student),
      stats: {
        uploadsCount: Number(stats?.uploadsCount || 0),
        totalDownloadsReceived: Number(stats?.totalDownloadsReceived || 0),
        bookmarksCount: Number(stats?.bookmarksCount || 0),
        downloadsHistoryCount: Number(stats?.downloadsHistoryCount || 0),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load profile' });
  }
}

async function updateProfile(req, res) {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can update student profiles' });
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

async function createRazorpayOrder(req, res) {
  try {
    const { planCode, billingCycle = 'monthly' } = req.body || {};
    const plan = PLAN_CATALOG.find((p) => p.code === String(planCode || '').toLowerCase());
    if (!plan || plan.code === 'free') {
      return res.status(400).json({ error: 'Select a paid plan (pro or campus) for Razorpay checkout.' });
    }
    const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const amountInr = cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    const amountPaise = amountInr * 100;
    const receipt = `cn_${req.user.id}_${Date.now()}`.slice(0, 40);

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
            userId: String(req.user.id),
            userRole: req.user.role,
            email: req.user.email,
            planCode: plan.code,
            billingCycle: cycle,
          },
        }),
      });
      const orderData = await rzpRes.json().catch(() => null);
      if (!rzpRes.ok || !orderData?.id) {
        return res.status(502).json({
          error: orderData?.error?.description || 'Could not create Razorpay order. Verify Razorpay API keys.',
        });
      }

      await db.execute(
        `INSERT INTO payment_orders (user_id, user_role, plan_code, billing_cycle, amount_inr, currency, provider, mode, razorpay_order_id, status)
         VALUES (?, ?, ?, ?, ?, 'INR', 'razorpay', 'live', ?, 'created')`,
        [req.user.id, req.user.role, plan.code, cycle, amountInr, orderData.id]
      );

      return res.status(201).json({
        mode: 'live',
        keyId: env.razorpayKeyId,
        orderId: orderData.id,
        amount: amountPaise,
        amountInr,
        currency: 'INR',
        planCode: plan.code,
        planName: plan.name,
        billingCycle: cycle,
      });
    }

    // Sandbox test order when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not yet configured
    const sandboxOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
    await db.execute(
      `INSERT INTO payment_orders (user_id, user_role, plan_code, billing_cycle, amount_inr, currency, provider, mode, razorpay_order_id, status)
       VALUES (?, ?, ?, ?, ?, 'INR', 'razorpay', 'sandbox', ?, 'created')`,
      [req.user.id, req.user.role, plan.code, cycle, amountInr, sandboxOrderId]
    );

    return res.status(201).json({
      mode: 'sandbox',
      keyId: null,
      orderId: sandboxOrderId,
      amount: amountPaise,
      amountInr,
      currency: 'INR',
      planCode: plan.code,
      planName: plan.name,
      billingCycle: cycle,
      sandboxHint: 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Render env vars to process live Razorpay payments.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to initialize Razorpay order' });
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
      'SELECT plan_code, billing_cycle, status, price_inr, started_at, updated_at FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
    );
    const planCode = row?.plan_code || 'free';
    const plan = PLAN_CATALOG.find((p) => p.code === planCode) || PLAN_CATALOG[0];
    return res.json({
      subscription: {
        planCode: plan.code,
        planName: plan.name,
        billingCycle: row?.billing_cycle || 'monthly',
        status: row?.status || 'active',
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

    const existing = await db.queryOne(
      'SELECT id FROM user_subscriptions WHERE user_id = ? AND user_role = ?',
      [req.user.id, req.user.role]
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
        [req.user.id, req.user.role, plan.code, cycle, priceInr]
      );
    }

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

module.exports = {
  register,
  login,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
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
  listPayments,
};

const path = require('path');
const db = require('../config/db');
const {
  storeUploadedFile,
  getStoredFile,
  deleteStoredFile,
  removeTempFile,
  getStorageMetadata,
} = require('../services/storageService');
const { verifyUploadedFileSignature, computeFileSha256 } = require('../middleware/upload');
const { sanitizeText } = require('../middleware/validate');
const { logAudit } = require('../services/auditService');
const { checkPublicationBookCensor } = require('../services/censorService');

const NOTE_SELECT_FIELDS = `
  SELECT
    n.*,
    s.full_name AS author_name,
    s.roll_number AS author_roll,
    s.avatar_color AS author_color,
    d.code AS department_code,
    d.name AS department_name,
    sem.number AS semester_number,
    sem.label AS semester_label,
    sub.code AS subject_code,
    sub.name AS subject_name,
    cat.slug AS category_slug,
    cat.name AS category_name,
    COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.note_id = n.id), 0) AS avg_rating,
    (SELECT COUNT(*) FROM reviews r WHERE r.note_id = n.id) AS review_count,
    (SELECT COUNT(*) FROM note_discussions nd WHERE nd.note_id = n.id) AS discussion_count
  FROM notes n
  JOIN students s ON s.id = n.student_id
  JOIN departments d ON d.id = n.department_id
  JOIN semesters sem ON sem.id = n.semester_id
  JOIN subjects sub ON sub.id = n.subject_id
  JOIN categories cat ON cat.id = n.category_id
`;

function formatNote(row, bookmarkedIds = new Set()) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    studentId: row.student_id,
    authorName: row.author_name,
    authorRoll: row.author_roll,
    authorColor: row.author_color,
    departmentId: row.department_id,
    departmentCode: row.department_code,
    departmentName: row.department_name,
    semesterId: row.semester_id,
    semesterNumber: row.semester_number,
    semesterLabel: row.semester_label,
    subjectId: row.subject_id,
    subjectCode: row.subject_code,
    subjectName: row.subject_name,
    categoryId: row.category_id,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    unitNumber: row.unit_number,
    fileName: row.file_name,
    originalName: row.original_name,
    fileType: row.file_type,
    fileSizeBytes: row.file_size_bytes,
    fileHash: row.file_hash || null,
    storageProvider: row.storage_provider,
    status: row.status,
    rejectionReason: row.rejection_reason,
    downloadCount: Number(row.download_count || 0),
    avgRating: Number(row.avg_rating || 0),
    reviewCount: Number(row.review_count || 0),
    discussionCount: Number(row.discussion_count || 0),
    tags: row.tags ? String(row.tags).split(',').map((t) => t.trim()).filter(Boolean) : [],
    isBookmarked: bookmarkedIds.has(row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getBookmarkedIdSet(user) {
  if (!user || user.role !== 'student') return new Set();
  const rows = await db.query('SELECT note_id FROM bookmarks WHERE student_id = ?', [user.id]);
  return new Set(rows.map((r) => r.note_id));
}

async function getTaxonomy(_req, res) {
  try {
    const [departments, semesters, subjects, categories] = await Promise.all([
      db.query('SELECT * FROM departments ORDER BY code ASC'),
      db.query('SELECT * FROM semesters ORDER BY number ASC'),
      db.query(
        `SELECT sub.*, d.code AS department_code, sem.number AS semester_number
         FROM subjects sub
         JOIN departments d ON d.id = sub.department_id
         JOIN semesters sem ON sem.id = sub.semester_id
         ORDER BY sub.code ASC`
      ),
      db.query('SELECT * FROM categories ORDER BY id ASC'),
    ]);

    return res.json({
      departments,
      semesters,
      subjects,
      categories,
      storage: getStorageMetadata(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load taxonomy' });
  }
}

async function listNotes(req, res) {
  try {
    const {
      search,
      departmentId,
      semesterId,
      subjectId,
      categoryId,
      unit,
      fileType,
      sort = 'newest',
      mine,
      status,
    } = req.query;

    const where = [];
    const params = [];

    if (mine === 'true' && req.user && req.user.role === 'student') {
      where.push('n.student_id = ?');
      params.push(req.user.id);
      if (status && ['pending', 'approved', 'rejected'].includes(status)) {
        where.push('n.status = ?');
        params.push(status);
      }
    } else {
      where.push("n.status = 'approved'");
    }

    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      const op = db.getClientType() === 'postgres' ? 'ILIKE' : 'LIKE';
      where.push(`(n.title ${op} ? OR n.description ${op} ? OR n.tags ${op} ? OR sub.name ${op} ? OR sub.code ${op} ?)`);
      params.push(q, q, q, q, q);
    }

    if (departmentId) {
      where.push('n.department_id = ?');
      params.push(Number(departmentId));
    }
    if (semesterId) {
      where.push('n.semester_id = ?');
      params.push(Number(semesterId));
    }
    if (subjectId) {
      where.push('n.subject_id = ?');
      params.push(Number(subjectId));
    }
    if (categoryId) {
      where.push('n.category_id = ?');
      params.push(Number(categoryId));
    }
    if (unit) {
      where.push('n.unit_number = ?');
      params.push(Number(unit));
    }
    if (fileType) {
      const normalizedType = String(fileType).toUpperCase();
      if (normalizedType === 'PPT') {
        where.push("UPPER(n.file_type) IN ('PPT', 'PPTX')");
      } else {
        where.push('UPPER(n.file_type) = ?');
        params.push(normalizedType);
      }
    }

    let orderBy = 'n.created_at DESC';
    if (sort === 'popular') orderBy = 'n.download_count DESC, n.created_at DESC';
    else if (sort === 'rating') orderBy = 'avg_rating DESC, review_count DESC, n.created_at DESC';
    else if (sort === 'oldest') orderBy = 'n.created_at ASC';

    const sql = `${NOTE_SELECT_FIELDS} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${orderBy}`;
    const [rows, bookmarkedIds] = await Promise.all([db.query(sql, params), getBookmarkedIdSet(req.user)]);

    return res.json({
      notes: rows.map((r) => formatNote(r, bookmarkedIds)),
      total: rows.length,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch notes' });
  }
}

async function getNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const row = await db.queryOne(`${NOTE_SELECT_FIELDS} WHERE n.id = ?`, [noteId]);
    if (!row) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const isOwner = req.user && req.user.role === 'student' && req.user.id === row.student_id;
    const isAdmin = req.user && req.user.role !== 'student';
    if (row.status !== 'approved' && !isOwner && !isAdmin) {
      return res.status(403).json({ error: 'This note is awaiting moderation approval' });
    }

    const [reviews, bookmarkedIds] = await Promise.all([
      db.query(
        `SELECT r.*, s.full_name AS student_name, s.roll_number AS student_roll, s.avatar_color AS student_color
         FROM reviews r
         JOIN students s ON s.id = r.student_id
         WHERE r.note_id = ?
         ORDER BY r.created_at DESC`,
        [noteId]
      ),
      getBookmarkedIdSet(req.user),
    ]);

    return res.json({
      note: formatNote(row, bookmarkedIds),
      reviews: reviews.map((rev) => ({
        id: rev.id,
        noteId: rev.note_id,
        studentId: rev.student_id,
        studentName: rev.student_name,
        studentRoll: rev.student_roll,
        studentColor: rev.student_color,
        rating: rev.rating,
        comment: rev.comment,
        createdAt: rev.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load note details' });
  }
}

async function uploadNote(req, res) {
  let storageKey;
  let storageProvider;
  let storedFile = false;
  let noteInserted = false;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a PDF, DOCX, PPT, or PPTX file' });
    }

    const extWithDot = path.extname(req.file.originalname).toLowerCase();
    // Magic-byte verification to block spoofed extensions/executables
    const signatureValid = verifyUploadedFileSignature(req.file.path, extWithDot);
    if (!signatureValid) {
      await removeTempFile(req.file.path);
      await logAudit({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'UPLOAD_BLOCKED_SIGNATURE',
        details: `Invalid file magic bytes for ${req.file.originalname}`,
        ipAddress: req.ip,
      });
      return res.status(400).json({
        error: 'File content signature does not match its extension. Upload rejected for security.',
      });
    }

    const fileHash = computeFileSha256(req.file.path);

    const { title, description, departmentId, semesterId, subjectId, categoryId, unitNumber, tags } = req.body || {};
    const cleanTitle = sanitizeText(title, 200);
    if (!cleanTitle || !departmentId || !semesterId || !subjectId || !categoryId) {
      await removeTempFile(req.file.path);
      return res.status(400).json({
        error: 'Title, department, semester, subject, and category are required',
      });
    }

    const duplicate = await db.queryOne('SELECT id, title FROM notes WHERE file_hash = ?', [fileHash]);
    if (duplicate) {
      await removeTempFile(req.file.path);
      return res.status(409).json({
        error: `Identical file already exists on CampusNotes ("${duplicate.title}").`,
      });
    }

    // Publication Book / Copyright Censor Check
    let fileSnippet = '';
    try {
      const fd = fs.openSync(req.file.path, 'r');
      const buf = Buffer.alloc(4096);
      const bytesRead = fs.readSync(fd, buf, 0, 4096, 0);
      fs.closeSync(fd);
      fileSnippet = buf.subarray(0, bytesRead).toString('latin1');
    } catch {
      fileSnippet = '';
    }

    const censorResult = checkPublicationBookCensor({
      title: cleanTitle,
      description: sanitizeText(description, 2000),
      tags: sanitizeText(tags, 255),
      originalName: req.file.originalname,
      snippet: fileSnippet,
    });

    if (censorResult.severity === 'blocked') {
      await removeTempFile(req.file.path);
      await logAudit({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'BOOK_CENSOR_BLOCKED',
        targetType: 'note',
        details: `${cleanTitle} — ${censorResult.matchedTerms.join(', ')}`,
        ipAddress: req.ip,
      });
      return res.status(403).json({
        error: censorResult.message,
        code: 'COPYRIGHT_CENSOR_BLOCKED',
        censor: censorResult,
      });
    }

    if (censorResult.severity === 'warning') {
      await logAudit({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'BOOK_CENSOR_FLAGGED',
        targetType: 'note',
        details: `${cleanTitle} — ${censorResult.matchedTerms.join(', ')}`,
        ipAddress: req.ip,
      });
    }

    const ext = extWithDot.replace('.', '').toUpperCase();
    const storageMeta = getStorageMetadata();
    storageProvider = storageMeta.provider;
    storageKey = storageProvider === 's3' ? `notes/${req.file.filename}` : req.file.filename;
    await storeUploadedFile(req.file.path, storageKey, req.file.mimetype);
    storedFile = true;
    if (storageProvider === 's3') {
      await removeTempFile(req.file.path);
    }

    const result = await db.execute(
      `INSERT INTO notes (
        title, description, student_id, department_id, semester_id, subject_id,
        category_id, unit_number, file_name, original_name, file_type, file_size_bytes,
        storage_provider, storage_key, file_hash, status, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cleanTitle,
        sanitizeText(description, 2000),
        req.user.id,
        Number(departmentId),
        Number(semesterId),
        Number(subjectId),
        Number(categoryId),
        unitNumber ? Number(unitNumber) : 1,
        req.file.filename,
        sanitizeText(req.file.originalname, 255),
        ext,
        req.file.size,
        storageProvider,
        storageKey,
        fileHash,
        'pending',
        sanitizeText(tags, 255),
      ]
    );
    noteInserted = true;

    const created = await db.queryOne(`${NOTE_SELECT_FIELDS} WHERE n.id = ?`, [result.insertId]);

    await db.execute(
      'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
      [
        req.user.id,
        'Upload Submitted',
        `Your note "${cleanTitle}" passed security verification and is queued for admin approval.`,
        'system',
      ]
    );

    await logAudit({
      actorEmail: req.user.email,
      actorRole: 'student',
      action: 'NOTE_UPLOADED',
      targetType: 'note',
      targetId: result.insertId,
      details: `SHA256:${fileHash.slice(0, 12)} (${ext})`,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      message: 'Note verified and submitted for admin approval.',
      note: formatNote(created),
    });
  } catch (err) {
    if (req.file && !noteInserted) {
      try {
        if (storedFile) {
          await deleteStoredFile(storageKey, storageProvider);
        } else {
          await removeTempFile(req.file.path);
        }
      } catch (cleanupErr) {
        console.error('Failed to clean up uploaded file after upload error:', cleanupErr);
      }
    }
    return res.status(500).json({ error: err.message || 'Upload failed' });
  }
}

async function updateNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const existing = await db.queryOne('SELECT * FROM notes WHERE id = ?', [noteId]);
    if (!existing) {
      return res.status(404).json({ error: 'Note not found' });
    }
    if (req.user.role === 'student' && existing.student_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own uploaded notes' });
    }

    const { title, description, unitNumber, tags } = req.body || {};
    await db.execute(
      `UPDATE notes
       SET title = COALESCE(?, title),
           description = COALESCE(?, description),
           unit_number = COALESCE(?, unit_number),
           tags = COALESCE(?, tags),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        title ? sanitizeText(title, 200) : null,
        description !== undefined ? sanitizeText(description, 2000) : null,
        unitNumber ? Number(unitNumber) : null,
        tags !== undefined ? sanitizeText(tags, 255) : null,
        noteId,
      ]
    );

    const updated = await db.queryOne(`${NOTE_SELECT_FIELDS} WHERE n.id = ?`, [noteId]);
    return res.json({ note: formatNote(updated) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update note' });
  }
}

async function deleteNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const existing = await db.queryOne('SELECT * FROM notes WHERE id = ?', [noteId]);
    if (!existing) {
      return res.status(404).json({ error: 'Note not found' });
    }
    if (req.user.role === 'student' && existing.student_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own uploaded notes' });
    }

    await db.execute('DELETE FROM notes WHERE id = ?', [noteId]);
    await deleteStoredFile(existing.storage_key, existing.storage_provider);

    await logAudit({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'NOTE_DELETED',
      targetType: 'note',
      targetId: noteId,
      details: existing.title,
      ipAddress: req.ip,
    });

    return res.json({ message: 'Note deleted successfully' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete note' });
  }
}

function safeHeaderFilename(name) {
  const cleaned = String(name || 'document.pdf')
    .replace(/[\u0000-\u001F\u007F-\uFFFF"\\]/g, '')
    .trim();
  return cleaned || 'document.pdf';
}

async function previewNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const note = await db.queryOne('SELECT * FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }
    const isOwner = req.user && req.user.role === 'student' && req.user.id === note.student_id;
    const isAdmin = req.user && req.user.role !== 'student';
    if (note.status !== 'approved' && !isOwner && !isAdmin) {
      return res.status(403).json({ error: 'Note is not approved for public preview' });
    }

    const fileBuffer = await getStoredFile(note.storage_provider, note.storage_key);
    if (!fileBuffer) {
      return res.status(404).json({ error: 'Stored file not found on server' });
    }

    if (String(note.file_type).toUpperCase() === 'PDF') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${safeHeaderFilename(note.original_name || note.file_name)}"`);
      return res.send(fileBuffer);
    }

    return res.json({
      previewSupported: false,
      fileType: note.file_type,
      message: 'Inline preview is available for PDF files. Download to view Office documents.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to preview note' });
  }
}

async function downloadNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const note = await db.queryOne('SELECT * FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }
    const isOwner = req.user && req.user.role === 'student' && req.user.id === note.student_id;
    const isAdmin = req.user && req.user.role !== 'student';
    if (note.status !== 'approved' && !isOwner && !isAdmin) {
      return res.status(403).json({ error: 'Note is not approved for public download' });
    }

    const fileBuffer = await getStoredFile(note.storage_provider, note.storage_key);
    if (!fileBuffer) {
      return res.status(404).json({ error: 'Stored file not found on server' });
    }

    await db.execute('UPDATE notes SET download_count = download_count + 1 WHERE id = ?', [noteId]);
    await db.execute('INSERT INTO downloads (note_id, student_id, ip_address) VALUES (?, ?, ?)', [
      noteId,
      req.user && req.user.role === 'student' ? req.user.id : null,
      req.ip || '127.0.0.1',
    ]);

    return res.attachment(safeHeaderFilename(note.original_name || note.file_name)).send(fileBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to download note' });
  }
}

async function toggleBookmark(req, res) {
  try {
    const noteId = Number(req.params.id);
    const note = await db.queryOne('SELECT id FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const existing = await db.queryOne('SELECT id FROM bookmarks WHERE note_id = ? AND student_id = ?', [
      noteId,
      req.user.id,
    ]);

    if (existing) {
      await db.execute('DELETE FROM bookmarks WHERE id = ?', [existing.id]);
      return res.json({ bookmarked: false });
    }

    await db.execute('INSERT INTO bookmarks (note_id, student_id) VALUES (?, ?)', [noteId, req.user.id]);
    return res.json({ bookmarked: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to toggle bookmark' });
  }
}

async function listBookmarks(req, res) {
  try {
    const rows = await db.query(
      `${NOTE_SELECT_FIELDS}
       JOIN bookmarks b ON b.note_id = n.id
       WHERE b.student_id = ? AND n.status = 'approved'
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    const bookmarkedIds = new Set(rows.map((r) => r.id));
    return res.json({ notes: rows.map((r) => formatNote(r, bookmarkedIds)) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load bookmarks' });
  }
}

async function downloadHistory(req, res) {
  try {
    const rows = await db.query(
      `SELECT d.id AS download_id, d.downloaded_at, n.id AS note_id, n.title, n.file_type, n.file_size_bytes,
              sub.code AS subject_code, sub.name AS subject_name, dept.code AS department_code
       FROM downloads d
       JOIN notes n ON n.id = d.note_id
       JOIN subjects sub ON sub.id = n.subject_id
       JOIN departments dept ON dept.id = n.department_id
       WHERE d.student_id = ?
       ORDER BY d.downloaded_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return res.json({ history: rows });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load download history' });
  }
}

async function addReview(req, res) {
  try {
    const noteId = Number(req.params.id);
    const { rating, comment } = req.body || {};
    const parsedRating = Number(rating);

    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5' });
    }

    const note = await db.queryOne('SELECT id, student_id, title FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const cleanComment = sanitizeText(comment, 1000);
    const existing = await db.queryOne('SELECT id FROM reviews WHERE note_id = ? AND student_id = ?', [
      noteId,
      req.user.id,
    ]);

    if (existing) {
      await db.execute('UPDATE reviews SET rating = ?, comment = ? WHERE id = ?', [
        parsedRating,
        cleanComment,
        existing.id,
      ]);
    } else {
      await db.execute('INSERT INTO reviews (note_id, student_id, rating, comment) VALUES (?, ?, ?, ?)', [
        noteId,
        req.user.id,
        parsedRating,
        cleanComment,
      ]);

      if (note.student_id !== req.user.id) {
        await db.execute(
          'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
          [
            note.student_id,
            `New ${parsedRating}★ Review`,
            `Someone reviewed your note "${note.title}".`,
            'review',
          ]
        );
      }
    }

    return res.status(201).json({ message: 'Review saved' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to save review' });
  }
}

async function reportNote(req, res) {
  try {
    const noteId = Number(req.params.id);
    const { reason, details } = req.body || {};
    const cleanReason = sanitizeText(reason, 120);
    if (!cleanReason) {
      return res.status(400).json({ error: 'Please select a reason for reporting' });
    }

    const note = await db.queryOne('SELECT id FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    await db.execute('INSERT INTO reports (note_id, student_id, reason, details) VALUES (?, ?, ?, ?)', [
      noteId,
      req.user.id,
      cleanReason,
      sanitizeText(details, 1000),
    ]);

    return res.status(201).json({ message: 'Report submitted to moderators' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to submit report' });
  }
}

async function listDiscussions(req, res) {
  try {
    const noteId = Number(req.params.id);
    const rows = await db.query(
      `SELECT d.*, s.full_name AS student_name, s.roll_number AS student_roll, s.avatar_color AS student_color
       FROM note_discussions d
       JOIN students s ON s.id = d.student_id
       WHERE d.note_id = ?
       ORDER BY d.upvotes DESC, d.created_at ASC`,
      [noteId]
    );

    let upvotedSet = new Set();
    if (req.user && req.user.role === 'student') {
      const ups = await db.query('SELECT discussion_id FROM discussion_upvotes WHERE student_id = ?', [req.user.id]);
      upvotedSet = new Set(ups.map((u) => u.discussion_id));
    }

    return res.json({
      discussions: rows.map((d) => ({
        id: d.id,
        noteId: d.note_id,
        studentId: d.student_id,
        studentName: d.student_name,
        studentRoll: d.student_roll,
        studentColor: d.student_color,
        parentId: d.parent_id,
        body: d.body,
        upvotes: Number(d.upvotes || 0),
        hasUpvoted: upvotedSet.has(d.id),
        createdAt: d.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load discussions' });
  }
}

async function addDiscussion(req, res) {
  try {
    const noteId = Number(req.params.id);
    const { body, parentId } = req.body || {};
    const cleanBody = sanitizeText(body, 1500);
    if (!cleanBody) {
      return res.status(400).json({ error: 'Please write a question or reply' });
    }

    const note = await db.queryOne('SELECT id FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const result = await db.execute(
      'INSERT INTO note_discussions (note_id, student_id, parent_id, body) VALUES (?, ?, ?, ?)',
      [noteId, req.user.id, parentId ? Number(parentId) : null, cleanBody]
    );

    return res.status(201).json({ id: result.insertId, message: 'Posted to discussion thread' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to post discussion message' });
  }
}

async function toggleDiscussionUpvote(req, res) {
  try {
    const discussionId = Number(req.params.discussionId);
    const existing = await db.queryOne(
      'SELECT id FROM discussion_upvotes WHERE discussion_id = ? AND student_id = ?',
      [discussionId, req.user.id]
    );

    if (existing) {
      await db.execute('DELETE FROM discussion_upvotes WHERE id = ?', [existing.id]);
      await db.execute('UPDATE note_discussions SET upvotes = MAX(0, upvotes - 1) WHERE id = ?', [discussionId]);
      return res.json({ upvoted: false });
    }

    await db.execute('INSERT INTO discussion_upvotes (discussion_id, student_id) VALUES (?, ?)', [
      discussionId,
      req.user.id,
    ]);
    await db.execute('UPDATE note_discussions SET upvotes = upvotes + 1 WHERE id = ?', [discussionId]);
    return res.json({ upvoted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to toggle upvote' });
  }
}

async function getLeaderboard(_req, res) {
  try {
    const contributors = await db.query(`
      SELECT
        s.id,
        s.full_name AS fullName,
        s.roll_number AS rollNumber,
        s.avatar_color AS avatarColor,
        d.code AS departmentCode,
        COUNT(DISTINCT n.id) AS uploadsCount,
        COALESCE(SUM(n.download_count), 0) AS totalDownloads,
        COALESCE(ROUND(AVG(r.rating), 1), 0) AS avgRating
      FROM students s
      LEFT JOIN departments d ON d.id = s.department_id
      JOIN notes n ON n.student_id = s.id AND n.status = 'approved'
      LEFT JOIN reviews r ON r.note_id = n.id
      WHERE s.is_active = 1
      GROUP BY s.id, s.full_name, s.roll_number, s.avatar_color, d.code
      ORDER BY totalDownloads DESC, uploadsCount DESC
      LIMIT 10
    `);

    const trendingSubjects = await db.query(`
      SELECT
        sub.id,
        sub.code,
        sub.name,
        d.code AS departmentCode,
        COUNT(n.id) AS notesCount,
        COALESCE(SUM(n.download_count), 0) AS totalDownloads
      FROM subjects sub
      JOIN departments d ON d.id = sub.department_id
      JOIN notes n ON n.subject_id = sub.id AND n.status = 'approved'
      GROUP BY sub.id, sub.code, sub.name, d.code
      ORDER BY totalDownloads DESC, notesCount DESC
      LIMIT 6
    `);

    return res.json({
      contributors: contributors.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        rollNumber: c.rollNumber,
        avatarColor: c.avatarColor || '#4F46E5',
        departmentCode: c.departmentCode || 'GEN',
        uploadsCount: Number(c.uploadsCount || 0),
        totalDownloads: Number(c.totalDownloads || 0),
        avgRating: Number(c.avgRating || 0),
      })),
      trendingSubjects: trendingSubjects.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        departmentCode: t.departmentCode,
        notesCount: Number(t.notesCount || 0),
        totalDownloads: Number(t.totalDownloads || 0),
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load leaderboard' });
  }
}

async function listRequests(req, res) {
  try {
    const { status } = req.query;
    const where = status && ['open', 'fulfilled'].includes(status) ? 'WHERE nr.status = ?' : '';
    const params = where ? [status] : [];

    const rows = await db.query(
      `SELECT
         nr.*,
         s.full_name AS student_name,
         s.roll_number AS student_roll,
         s.avatar_color AS student_color,
         d.code AS department_code,
         sub.code AS subject_code,
         sub.name AS subject_name,
         fn.title AS fulfilled_note_title
       FROM note_requests nr
       JOIN students s ON s.id = nr.student_id
       LEFT JOIN departments d ON d.id = nr.department_id
       LEFT JOIN subjects sub ON sub.id = nr.subject_id
       LEFT JOIN notes fn ON fn.id = nr.fulfilled_note_id
       ${where}
       ORDER BY CASE WHEN nr.status = 'open' THEN 0 ELSE 1 END, nr.upvotes DESC, nr.created_at DESC`,
      params
    );

    let upvotedSet = new Set();
    if (req.user && req.user.role === 'student') {
      const ups = await db.query('SELECT request_id FROM request_upvotes WHERE student_id = ?', [req.user.id]);
      upvotedSet = new Set(ups.map((u) => u.request_id));
    }

    return res.json({
      requests: rows.map((r) => ({
        id: r.id,
        title: r.title,
        details: r.details || '',
        studentId: r.student_id,
        studentName: r.student_name,
        studentRoll: r.student_roll,
        studentColor: r.student_color || '#4F46E5',
        departmentId: r.department_id,
        departmentCode: r.department_code || 'ALL',
        subjectId: r.subject_id,
        subjectCode: r.subject_code || null,
        subjectName: r.subject_name || null,
        status: r.status,
        fulfilledNoteId: r.fulfilled_note_id,
        fulfilledNoteTitle: r.fulfilled_note_title || null,
        upvotes: Number(r.upvotes || 0),
        hasUpvoted: upvotedSet.has(r.id),
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load note requests' });
  }
}

async function createRequest(req, res) {
  try {
    const { title, details, departmentId, subjectId } = req.body || {};
    const cleanTitle = sanitizeText(title, 200);
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Please enter a concise title for your note request' });
    }

    const result = await db.execute(
      `INSERT INTO note_requests (title, details, student_id, department_id, subject_id, status, upvotes)
       VALUES (?, ?, ?, ?, ?, 'open', 1)`,
      [
        cleanTitle,
        sanitizeText(details, 1000),
        req.user.id,
        departmentId ? Number(departmentId) : null,
        subjectId ? Number(subjectId) : null,
      ]
    );

    await db.execute('INSERT INTO request_upvotes (request_id, student_id) VALUES (?, ?)', [
      result.insertId,
      req.user.id,
    ]);

    return res.status(201).json({ id: result.insertId, message: 'Study request posted!' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create request' });
  }
}

async function toggleRequestUpvote(req, res) {
  try {
    const requestId = Number(req.params.requestId);
    const existing = await db.queryOne(
      'SELECT id FROM request_upvotes WHERE request_id = ? AND student_id = ?',
      [requestId, req.user.id]
    );

    if (existing) {
      await db.execute('DELETE FROM request_upvotes WHERE id = ?', [existing.id]);
      await db.execute(
        'UPDATE note_requests SET upvotes = CASE WHEN upvotes > 0 THEN upvotes - 1 ELSE 0 END WHERE id = ?',
        [requestId]
      );
      return res.json({ upvoted: false });
    }

    await db.execute('INSERT INTO request_upvotes (request_id, student_id) VALUES (?, ?)', [
      requestId,
      req.user.id,
    ]);
    await db.execute('UPDATE note_requests SET upvotes = upvotes + 1 WHERE id = ?', [requestId]);
    return res.json({ upvoted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to toggle request upvote' });
  }
}

async function fulfillRequest(req, res) {
  try {
    const requestId = Number(req.params.requestId);
    const { noteId } = req.body || {};

    const existing = await db.queryOne('SELECT id, student_id, title FROM note_requests WHERE id = ?', [requestId]);
    if (!existing) {
      return res.status(404).json({ error: 'Request not found' });
    }

    let linkedNoteId = null;
    if (noteId) {
      const note = await db.queryOne("SELECT id FROM notes WHERE id = ? AND status = 'approved'", [Number(noteId)]);
      if (!note) {
        return res.status(400).json({ error: 'Linked note must be an approved note in the library' });
      }
      linkedNoteId = note.id;
    }

    await db.execute(
      "UPDATE note_requests SET status = 'fulfilled', fulfilled_note_id = ? WHERE id = ?",
      [linkedNoteId, requestId]
    );

    if (existing.student_id !== req.user.id) {
      await db.execute(
        'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
        [
          existing.student_id,
          'Note Request Fulfilled',
          `Your request "${existing.title}" has been marked fulfilled by a campus peer.`,
          'system',
        ]
      );
    }

    return res.json({ id: requestId, status: 'fulfilled', fulfilledNoteId: linkedNoteId });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fulfill request' });
  }
}

async function listCollections(req, res) {
  try {
    const collections = await db.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM collection_notes cn JOIN notes n ON n.id = cn.note_id WHERE cn.collection_id = c.id AND n.status = 'approved') AS notes_count
       FROM study_collections c
       WHERE c.student_id = ?
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );

    const links = await db.query(
      `SELECT cn.collection_id, cn.note_id
       FROM collection_notes cn
       JOIN study_collections c ON c.id = cn.collection_id
       WHERE c.student_id = ?`,
      [req.user.id]
    );

    const noteIdsByCollection = {};
    for (const row of links) {
      noteIdsByCollection[row.collection_id] = noteIdsByCollection[row.collection_id] || [];
      noteIdsByCollection[row.collection_id].push(row.note_id);
    }

    return res.json({
      collections: collections.map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color || 'indigo',
        notesCount: Number(c.notes_count || 0),
        noteIds: noteIdsByCollection[c.id] || [],
        createdAt: c.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load study collections' });
  }
}

async function createCollection(req, res) {
  try {
    const { name, color } = req.body || {};
    const cleanName = sanitizeText(name, 100);
    if (!cleanName) {
      return res.status(400).json({ error: 'Collection name is required' });
    }
    const allowedColors = new Set(['indigo', 'emerald', 'amber', 'rose', 'violet']);
    const chosenColor = allowedColors.has(color) ? color : 'indigo';

    const result = await db.execute(
      'INSERT INTO study_collections (student_id, name, color) VALUES (?, ?, ?)',
      [req.user.id, cleanName, chosenColor]
    );

    return res.status(201).json({
      collection: {
        id: result.insertId,
        name: cleanName,
        color: chosenColor,
        notesCount: 0,
        noteIds: [],
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create collection' });
  }
}

async function deleteCollection(req, res) {
  try {
    const collectionId = Number(req.params.collectionId);
    await db.execute('DELETE FROM study_collections WHERE id = ? AND student_id = ?', [
      collectionId,
      req.user.id,
    ]);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete collection' });
  }
}

async function getCollectionNotes(req, res) {
  try {
    const collectionId = Number(req.params.collectionId);
    const col = await db.queryOne('SELECT id, name, color FROM study_collections WHERE id = ? AND student_id = ?', [
      collectionId,
      req.user.id,
    ]);
    if (!col) {
      return res.status(404).json({ error: 'Collection not found' });
    }

    const [rows, bookmarkedIds] = await Promise.all([
      db.query(
        `${NOTE_SELECT_FIELDS}
         JOIN collection_notes cn ON cn.note_id = n.id
         WHERE cn.collection_id = ? AND n.status = 'approved'
         ORDER BY cn.added_at DESC`,
        [collectionId]
      ),
      getBookmarkedIdSet(req.user),
    ]);

    return res.json({
      collection: col,
      notes: rows.map((r) => formatNote(r, bookmarkedIds)),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load collection notes' });
  }
}

async function toggleCollectionNote(req, res) {
  try {
    const collectionId = Number(req.params.collectionId);
    const noteId = Number(req.body?.noteId);

    const col = await db.queryOne('SELECT id FROM study_collections WHERE id = ? AND student_id = ?', [
      collectionId,
      req.user.id,
    ]);
    if (!col) {
      return res.status(404).json({ error: 'Collection not found' });
    }

    const note = await db.queryOne('SELECT id FROM notes WHERE id = ?', [noteId]);
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const existing = await db.queryOne(
      'SELECT id FROM collection_notes WHERE collection_id = ? AND note_id = ?',
      [collectionId, noteId]
    );
    if (existing) {
      await db.execute('DELETE FROM collection_notes WHERE id = ?', [existing.id]);
      return res.json({ added: false });
    }

    await db.execute('INSERT INTO collection_notes (collection_id, note_id) VALUES (?, ?)', [
      collectionId,
      noteId,
    ]);
    return res.json({ added: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update collection' });
  }
}

async function censorCheck(req, res) {
  const { title = '', description = '', tags = '', originalName = '' } = req.body || {};
  const result = checkPublicationBookCensor({ title, description, tags, originalName });
  return res.json({ censor: result });
}

module.exports = {
  getTaxonomy,
  censorCheck,
  listNotes,
  getNote,
  uploadNote,
  updateNote,
  deleteNote,
  previewNote,
  downloadNote,
  toggleBookmark,
  listBookmarks,
  downloadHistory,
  addReview,
  reportNote,
  listDiscussions,
  addDiscussion,
  toggleDiscussionUpvote,
  getLeaderboard,
  listRequests,
  createRequest,
  toggleRequestUpvote,
  fulfillRequest,
  listCollections,
  createCollection,
  deleteCollection,
  getCollectionNotes,
  toggleCollectionNote,
};

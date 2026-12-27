const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const mysql = require('mysql2/promise');
const { Pool: PgPool } = require('pg');
const env = require('./env');

let sqliteDb = null;
let mysqlPool = null;
let pgPool = null;

function getClientType() {
  if (env.dbClient === 'postgres' || env.dbClient === 'postgresql' || env.dbClient === 'pg') {
    return 'postgres';
  }
  if (env.dbClient === 'mysql') {
    return 'mysql';
  }
  return 'sqlite';
}

function getDatabaseInfo() {
  const client = getClientType();
  return {
    client,
    persistent: client === 'postgres' || client === 'mysql',
    label:
      client === 'postgres'
        ? 'PostgreSQL (Persistent)'
        : client === 'mysql'
        ? 'MySQL (Persistent)'
        : 'SQLite (Local)',
  };
}

// Convert `?` placeholders to PostgreSQL `$1, $2, ...` safely (ignoring single-quoted literals)
function toPostgresParams(sql) {
  let index = 0;
  let inSingle = false;
  let out = '';
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingle && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingle = !inSingle;
      out += ch;
      continue;
    }
    if (ch === '?' && !inSingle) {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

async function createMysqlSchema(pool) {
  const schemaPath = path.resolve(__dirname, '..', '..', 'database', 'schema.sql');
  if (!fs.existsSync(schemaPath)) return;
  const raw = fs.readFileSync(schemaPath, 'utf8');
  const statements = raw
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s && !/^CREATE DATABASE/i.test(s) && !/^USE\s+/i.test(s));

  for (const stmt of statements) {
    await pool.query(stmt);
  }
}

async function createPostgresSchema(pool) {
  const schemaPath = path.resolve(__dirname, '..', '..', 'database', 'schema.postgres.sql');
  if (!fs.existsSync(schemaPath)) return;
  const raw = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(raw);
}

async function initDatabase() {
  const client = getClientType();

  if (client === 'postgres') {
    if (!pgPool) {
      const config = env.databaseUrl
        ? {
            connectionString: env.databaseUrl,
            ssl: env.dbSsl ? { rejectUnauthorized: false } : undefined,
            max: 10,
            connectionTimeoutMillis: 15000,
            idleTimeoutMillis: 30000,
          }
        : {
            host: env.dbHost,
            port: env.dbPort,
            user: env.dbUser,
            password: env.dbPassword,
            database: env.dbName,
            ssl: env.dbSsl ? { rejectUnauthorized: false } : undefined,
            max: 10,
            connectionTimeoutMillis: 15000,
            idleTimeoutMillis: 30000,
          };
      pgPool = new PgPool(config);
      pgPool.on('error', (err) => {
        console.error('PostgreSQL pool error:', err.message);
      });
      await createPostgresSchema(pgPool);
    }
    return;
  }

  if (client === 'mysql') {
    if (!mysqlPool) {
      mysqlPool = mysql.createPool({
        host: env.dbHost,
        port: env.dbPort,
        user: env.dbUser,
        password: env.dbPassword,
        database: env.dbName,
        ssl: env.dbSsl ? { rejectUnauthorized: false } : undefined,
        waitForConnections: true,
        connectionLimit: 10,
      });
      await createMysqlSchema(mysqlPool);
    }
    return;
  }

  if (!sqliteDb) {
    const dir = path.dirname(env.sqlitePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    sqliteDb = new DatabaseSync(env.sqlitePath);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    createSqliteSchema(sqliteDb);
  }
}

function createSqliteSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS semesters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number INTEGER NOT NULL UNIQUE,
      label TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER NOT NULL,
      semester_id INTEGER NOT NULL,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      credits INTEGER DEFAULT 4,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      roll_number TEXT UNIQUE,
      department_id INTEGER,
      semester_id INTEGER,
      bio TEXT,
      avatar_color TEXT DEFAULT '#2563EB',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'moderator',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      student_id INTEGER NOT NULL,
      department_id INTEGER NOT NULL,
      semester_id INTEGER NOT NULL,
      subject_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      unit_number INTEGER DEFAULT 1,
      file_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      storage_provider TEXT DEFAULT 'local',
      storage_key TEXT NOT NULL,
      file_hash TEXT,
      status TEXT DEFAULT 'pending',
      rejection_reason TEXT,
      download_count INTEGER DEFAULT 0,
      tags TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      student_id INTEGER,
      downloaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      ip_address TEXT,
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (note_id, student_id),
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (note_id, student_id),
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT DEFAULT 'system',
      is_read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT DEFAULT 'open',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS note_discussions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      parent_id INTEGER,
      body TEXT NOT NULL,
      upvotes INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES note_discussions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS discussion_upvotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      discussion_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      UNIQUE (discussion_id, student_id),
      FOREIGN KEY (discussion_id) REFERENCES note_discussions(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_email TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      details TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS note_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      details TEXT,
      student_id INTEGER NOT NULL,
      department_id INTEGER,
      subject_id INTEGER,
      status TEXT DEFAULT 'open',
      fulfilled_note_id INTEGER,
      upvotes INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (fulfilled_note_id) REFERENCES notes(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS request_upvotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      UNIQUE (request_id, student_id),
      FOREIGN KEY (request_id) REFERENCES note_requests(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      color TEXT DEFAULT 'indigo',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS collection_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id INTEGER NOT NULL,
      note_id INTEGER NOT NULL,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (collection_id, note_id),
      FOREIGN KEY (collection_id) REFERENCES study_collections(id) ON DELETE CASCADE,
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      subject_code TEXT,
      title TEXT NOT NULL,
      exam_date TEXT NOT NULL,
      is_completed INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS security_passes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_role TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      biometric_enabled INTEGER DEFAULT 0,
      platform_label TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, user_role)
    );

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_role TEXT NOT NULL,
      plan_code TEXT NOT NULL DEFAULT 'free',
      billing_cycle TEXT NOT NULL DEFAULT 'monthly',
      status TEXT NOT NULL DEFAULT 'active',
      price_inr INTEGER NOT NULL DEFAULT 0,
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, user_role)
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payment_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_role TEXT NOT NULL,
      guest_email TEXT,
      registration_token TEXT,
      registration_used INTEGER NOT NULL DEFAULT 0,
      plan_code TEXT NOT NULL,
      billing_cycle TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      provider TEXT NOT NULL DEFAULT 'razorpay',
      mode TEXT NOT NULL DEFAULT 'live',
      razorpay_order_id TEXT NOT NULL UNIQUE,
      razorpay_payment_id TEXT,
      razorpay_signature TEXT,
      status TEXT NOT NULL DEFAULT 'created',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS account_standing (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL UNIQUE,
      reward_points INTEGER NOT NULL DEFAULT 0,
      penalty_points INTEGER NOT NULL DEFAULT 0,
      warnings_count INTEGER NOT NULL DEFAULT 0,
      blocked_until INTEGER,
      maintenance_mode INTEGER NOT NULL DEFAULT 0,
      last_reason TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS account_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      points_delta INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL,
      created_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const noteCols = db.prepare('PRAGMA table_info(notes)').all();
  if (!noteCols.some((c) => c.name === 'file_hash')) {
    db.exec('ALTER TABLE notes ADD COLUMN file_hash TEXT;');
  }
  const paymentCols = db.prepare('PRAGMA table_info(payment_orders)').all();
  if (!paymentCols.some((c) => c.name === 'guest_email')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN guest_email TEXT;');
  }
  if (!paymentCols.some((c) => c.name === 'registration_token')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN registration_token TEXT;');
  }
  if (!paymentCols.some((c) => c.name === 'registration_used')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN registration_used INTEGER NOT NULL DEFAULT 0;');
  }
}

async function query(sql, params = []) {
  await initDatabase();
  const client = getClientType();
  if (client === 'postgres') {
    const res = await pgPool.query(toPostgresParams(sql), params);
    return res.rows;
  }
  if (client === 'mysql') {
    const [rows] = await mysqlPool.execute(sql, params);
    return rows;
  }
  const stmt = sqliteDb.prepare(sql);
  return stmt.all(...params);
}

async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function execute(sql, params = []) {
  await initDatabase();
  const client = getClientType();
  if (client === 'postgres') {
    let pgSql = toPostgresParams(sql).trim();
    const isInsert = /^INSERT\s+INTO\s+/i.test(pgSql);
    const hasNoIdTable = /^INSERT\s+INTO\s+site_settings\b/i.test(pgSql);
    if (isInsert && !hasNoIdTable && !/\bRETURNING\b/i.test(pgSql)) {
      pgSql = pgSql.replace(/;?\s*$/, ' RETURNING id');
    }
    const res = await pgPool.query(pgSql, params);
    return {
      insertId: isInsert && !hasNoIdTable ? Number(res.rows?.[0]?.id || 0) : 0,
      affectedRows: Number(res.rowCount || 0),
    };
  }
  if (client === 'mysql') {
    const [result] = await mysqlPool.execute(sql, params);
    return {
      insertId: Number(result.insertId || 0),
      affectedRows: Number(result.affectedRows || 0),
    };
  }
  const stmt = sqliteDb.prepare(sql);
  const result = stmt.run(...params);
  return {
    insertId: Number(result.lastInsertRowid || 0),
    affectedRows: Number(result.changes || 0),
  };
}

async function closeDatabase() {
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  if (mysqlPool) {
    await mysqlPool.end();
    mysqlPool = null;
  }
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}

module.exports = {
  initDatabase,
  query,
  queryOne,
  execute,
  closeDatabase,
  getClientType,
  getDatabaseInfo,
  toPostgresParams,
};

/**
 * CampusNotes SQLite -> PostgreSQL Live Data Migration Script
 *
 * Usage:
 *   DATABASE_URL="postgres://user:pass@host:5432/campusnotes" npm run migrate:postgres
 *
 * Safely copies all tables in foreign-key order, preserves bcrypt password hashes,
 * skips duplicate rows (ON CONFLICT DO NOTHING), and resets PostgreSQL SERIAL sequences.
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');
const env = require('../config/env');

const TABLES_IN_ORDER = [
  'departments',
  'semesters',
  'subjects',
  'categories',
  'students',
  'admins',
  'notes',
  'downloads',
  'reviews',
  'bookmarks',
  'notifications',
  'reports',
  'note_discussions',
  'discussion_upvotes',
  'audit_logs',
  'note_requests',
  'request_upvotes',
  'study_collections',
  'collection_notes',
  'exam_schedules',
  'security_passes',
  'user_subscriptions',
  'password_resets',
  'payment_orders',
  'account_standing',
  'account_events',
  'site_settings',
];

async function migrate() {
  const databaseUrl = process.env.DATABASE_URL || env.databaseUrl;
  if (!databaseUrl || !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
    console.error('Error: Set DATABASE_URL to your PostgreSQL connection string (postgres://...)');
    process.exit(1);
  }

  const sqlitePath = process.env.SQLITE_PATH
    ? path.resolve(__dirname, '..', process.env.SQLITE_PATH)
    : env.sqlitePath;

  if (!fs.existsSync(sqlitePath)) {
    console.error(`Error: SQLite database not found at ${sqlitePath}`);
    process.exit(1);
  }

  const sqlite = new DatabaseSync(sqlitePath);
  const pg = new Pool({
    connectionString: databaseUrl,
    ssl: /localhost|127\.0\.0\.1/i.test(databaseUrl) ? undefined : { rejectUnauthorized: false },
  });

  try {
    console.log('1) Applying advanced PostgreSQL schema...');
    const schemaPath = path.resolve(__dirname, '..', '..', 'database', 'schema.postgres.sql');
    await pg.query(fs.readFileSync(schemaPath, 'utf8'));

    console.log(`2) Migrating data from ${sqlitePath}...`);
    for (const table of TABLES_IN_ORDER) {
      const exists = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
        .get(table);
      if (!exists) continue;

      const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
      if (!rows.length) {
        console.log(`   - ${table}: 0 rows (skipped)`);
        continue;
      }

      const columns = Object.keys(rows[0]);
      const colList = columns.map((c) => `"${c}"`).join(', ');
      const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
      const insertSql = `INSERT INTO ${table} (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

      let inserted = 0;
      for (const row of rows) {
        const values = columns.map((c) => row[c]);
        const res = await pg.query(insertSql, values);
        inserted += res.rowCount || 0;
      }

      // Reset SERIAL sequence to MAX(id)
      if (columns.includes('id')) {
        await pg.query(
          `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), true)`
        );
      }

      console.log(`   - ${table}: ${inserted}/${rows.length} rows migrated`);
    }

    console.log('Migration complete! All users, bcrypt password hashes, notes, and plans are now in PostgreSQL.');
  } finally {
    sqlite.close();
    await pg.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});

import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('DOCTOR','LAB_STAFF','ADMIN')),
      password_hash TEXT NOT NULL, failed_logins INTEGER NOT NULL DEFAULT 0, locked_until INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS patients (
      nhs_number TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL, birth_date TEXT NOT NULL,
      identity_conflict INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS lab_versions (
      code TEXT NOT NULL, version INTEGER NOT NULL, config TEXT NOT NULL,
      published_by TEXT NOT NULL, published_at TEXT NOT NULL, PRIMARY KEY (code, version));
    CREATE TABLE IF NOT EXISTS imports (
      id INTEGER PRIMARY KEY, lab TEXT, lab_version INTEGER, file_name TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
      at TEXT NOT NULL, total INTEGER NOT NULL, imported INTEGER NOT NULL, held INTEGER NOT NULL,
      duplicates INTEGER NOT NULL, error TEXT);
    CREATE TABLE IF NOT EXISTS results (
      id INTEGER PRIMARY KEY, import_id INTEGER NOT NULL REFERENCES imports(id),
      lab TEXT NOT NULL, source_id TEXT NOT NULL, content_hash TEXT NOT NULL,
      nhs_number TEXT NOT NULL REFERENCES patients(nhs_number),
      test_code TEXT NOT NULL, test_name TEXT NOT NULL, comparator TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL,
      original_value TEXT NOT NULL, original_unit TEXT NOT NULL, collected_at TEXT NOT NULL,
      flag TEXT NOT NULL CHECK (flag IN ('normal','abnormal','critical')), notes TEXT NOT NULL,
      disputed INTEGER NOT NULL DEFAULT 0,
      reviewed_by INTEGER REFERENCES users(id), reviewed_at TEXT,
      UNIQUE (lab, source_id));
    -- one row for EVERY record in every file: the proof that nothing was dropped
    CREATE TABLE IF NOT EXISTS import_rows (
      id INTEGER PRIMARY KEY, import_id INTEGER NOT NULL REFERENCES imports(id), position INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('imported','held','duplicate')),
      source_id TEXT NOT NULL, nhs_number TEXT, content_hash TEXT NOT NULL, reasons TEXT NOT NULL,
      possible_flag TEXT, raw TEXT NOT NULL, source TEXT NOT NULL,
      resolution TEXT CHECK (resolution IN ('corrected','dismissed')),
      resolved_by INTEGER REFERENCES users(id), resolved_at TEXT, resolution_reason TEXT);
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY, content_hash TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
      at TEXT NOT NULL, body TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS comments_no_update BEFORE UPDATE ON comments
      BEGIN SELECT RAISE(ABORT, 'comments are append-only'); END;
    CREATE TRIGGER IF NOT EXISTS comments_no_delete BEFORE DELETE ON comments
      BEGIN SELECT RAISE(ABORT, 'comments are append-only'); END;
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id INTEGER, username TEXT NOT NULL,
      action TEXT NOT NULL, detail TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log
      BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log
      BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
  `);
  return db;
}

export function transaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = work();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

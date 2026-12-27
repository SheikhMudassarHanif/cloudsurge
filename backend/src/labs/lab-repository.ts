import type { Db } from '../core/database';
import type { LabConfig } from '../domain/lab-config';

export type LabVersion = { version: number; publishedBy: string; publishedAt: string; config: LabConfig };

/** Versions are only ever added, never edited, so every import can be traced to its rules. */
export function saveVersion(db: Db, config: LabConfig, publishedBy: string): number {
  const { next } = db.prepare('SELECT COALESCE(MAX(version), 0) + 1 next FROM lab_versions WHERE code = ?').get(config.code) as any;
  db.prepare('INSERT INTO lab_versions (code, version, config, published_by, published_at) VALUES (?,?,?,?,?)')
    .run(config.code, next, JSON.stringify(config), publishedBy, new Date().toISOString());
  return next;
}

export function versions(db: Db, code: string): LabVersion[] {
  const rows = db.prepare(
    'SELECT version, published_by publishedBy, published_at publishedAt, config FROM lab_versions WHERE code = ? ORDER BY version DESC',
  ).all(code) as any[];
  return rows.map((r) => ({ ...r, config: JSON.parse(r.config) }));
}

/** The newest version of every lab. */
export function activeLabs(db: Db): { config: LabConfig; version: number }[] {
  const rows = db.prepare(
    `SELECT config, version FROM lab_versions v
     WHERE version = (SELECT MAX(version) FROM lab_versions WHERE code = v.code) ORDER BY code`,
  ).all() as any[];
  return rows.map((r) => ({ version: r.version, config: JSON.parse(r.config) }));
}

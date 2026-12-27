import { hashPassword } from '../auth/passwords';
import { DEFAULT_LABS } from '../labs/default-labs';
import { activeLabs, saveVersion } from '../labs/lab-repository';
import type { Db } from './database';

/** Local demo accounts only, listed in the README as the brief asks. */
export const SEED_USERS = [
  { username: 'doctor', name: 'Dr Demo', role: 'DOCTOR', password: 'Doctor-Demo-2026!' },
  { username: 'labstaff', name: 'Lab Demo', role: 'LAB_STAFF', password: 'Lab-Demo-2026!' },
  { username: 'admin', name: 'Admin Demo', role: 'ADMIN', password: 'Admin-Demo-2026!' },
];

export function seed(db: Db) {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo accounts must not be seeded in production');
  const insert = db.prepare('INSERT OR IGNORE INTO users (username, name, role, password_hash) VALUES (?,?,?,?)');
  for (const u of SEED_USERS) insert.run(u.username, u.name, u.role, hashPassword(u.password));
  if (!activeLabs(db).length) for (const lab of DEFAULT_LABS) saveVersion(db, lab, 'system');
}

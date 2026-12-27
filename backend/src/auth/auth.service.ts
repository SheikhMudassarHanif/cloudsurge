import { HttpException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AuditService, DB } from '../core/audit.service';
import type { Db } from '../core/database';
import { hashPassword, verifyPassword } from './passwords';

export type Role = 'DOCTOR' | 'LAB_STAFF' | 'ADMIN';
export interface SessionUser { id: number; username: string; name: string; role: Role }

const IDLE_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const DUMMY_HASH = hashPassword('timing-equaliser');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  login(username: string, password: string): { token: string; user: SessionUser } {
    const row = this.db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
    if (row?.locked_until > Date.now()) {
      this.audit.log(row, 'LOGIN_BLOCKED');
      throw new HttpException('Account temporarily locked. Try again later.', 429);
    }
    // hash even for unknown users so response time does not reveal which usernames exist
    const ok = verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !ok) {
      if (row) {
        const failures = row.failed_logins + 1;
        const lock = failures >= MAX_FAILURES;
        this.db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?')
          .run(lock ? 0 : failures, lock ? Date.now() + LOCK_MS : null, row.id);
      }
      this.audit.log(row ?? null, 'LOGIN_FAILED', {}, username);
      throw new UnauthorizedException('Wrong username or password');
    }
    this.db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(row.id);
    const token = randomBytes(32).toString('hex');
    // only the hash is stored: a copy of the database cannot be used to hijack sessions
    this.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha256(token), row.id, Date.now() + IDLE_MS);
    this.audit.log(row, 'LOGIN');
    return { token, user: { id: row.id, username: row.username, name: row.name, role: row.role } };
  }

  userFor(token: string): SessionUser | null {
    const hash = sha256(token);
    const row = this.db.prepare(
      `SELECT u.id, u.username, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`).get(hash, Date.now()) as any;
    if (!row) return null;
    this.db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(Date.now() + IDLE_MS, hash);
    return { ...row };
  }

  logout(token: string, user: SessionUser) {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    this.audit.log(user, 'LOGOUT');
  }
}

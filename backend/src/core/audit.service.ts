import { Inject, Injectable } from '@nestjs/common';
import type { Db } from './database';

export const DB = 'DB';

@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Detail holds record IDs and counts, not names or values. */
  log(user: { id: number; username: string } | null, action: string, detail: object = {}, attempted = '') {
    this.db
      .prepare('INSERT INTO audit_log (at, user_id, username, action, detail) VALUES (?,?,?,?,?)')
      .run(new Date().toISOString(), user?.id ?? null, user?.username ?? attempted.slice(0, 64), action, JSON.stringify(detail));
  }

  recent(limit = 200) {
    return this.db.prepare('SELECT id, at, username, action, detail FROM audit_log ORDER BY id DESC LIMIT ?').all(limit);
  }
}

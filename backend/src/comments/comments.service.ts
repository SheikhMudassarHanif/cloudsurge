import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { AuditService, DB } from '../core/audit.service';
import type { Db } from '../core/database';

export type Comment = { id: number; author: string; at: string; body: string };

/** Comments belong to the lab's record, so a note on a held row stays with the result it becomes. */
@Injectable()
export class CommentsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  add(table: 'results' | 'import_rows', id: number, body: unknown, user: SessionUser) {
    const text = typeof body === 'string' ? body.trim() : '';
    if (!text) throw new BadRequestException('Write a comment first');
    if (text.length > 500) throw new BadRequestException('A comment can be 500 characters at most');
    // table is one of two fixed names above, never user input
    const record = this.db.prepare(`SELECT content_hash hash FROM ${table} WHERE id = ?`).get(id) as any;
    if (!record) throw new NotFoundException('No such record');
    this.db.prepare('INSERT INTO comments (content_hash, user_id, at, body) VALUES (?,?,?,?)')
      .run(record.hash, user.id, new Date().toISOString(), text);
    this.audit.log(user, 'ADD_COMMENT', table === 'results' ? { resultId: id } : { rowId: id });
    return { id };
  }

  of(contentHash: string): Comment[] {
    return this.db.prepare(
      'SELECT c.id, u.name author, c.at, c.body FROM comments c JOIN users u ON u.id = c.user_id WHERE c.content_hash = ? ORDER BY c.id',
    ).all(contentHash) as Comment[];
  }
}

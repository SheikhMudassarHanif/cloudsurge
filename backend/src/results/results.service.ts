import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CommentsService } from '../comments/comments.service';
import { AuditService, DB } from '../core/audit.service';
import type { SessionUser } from '../auth/auth.service';
import type { Db } from '../core/database';

import { rangeText } from '../domain/validation/explain';

export interface SearchQuery { criticalOnly?: boolean; patient?: string }

@Injectable()
export class ResultsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService,
    private readonly comments: CommentsService) {}

  search(query: SearchQuery, user: SessionUser) {
    const term = typeof query?.patient === 'string' ? query.patient.trim().slice(0, 100) : '';
    const criticalOnly = query?.criticalOnly === true;
    const where: string[] = [];
    const args: string[] = [];
    if (criticalOnly) where.push(`r.flag = 'critical'`);
    if (term) {
      where.push(`(p.name LIKE ? ESCAPE '\\' OR p.nhs_number = ?)`);
      args.push(`%${term.replace(/[\\%_]/g, '\\$&')}%`, term.replace(/\s/g, ''));
    }
    const rows = this.db.prepare(
      `SELECT r.id, r.content_hash hash, r.lab, p.name patientName, p.nhs_number nhsNumber, p.birth_date birthDate, p.identity_conflict identityConflict,
              EXISTS (SELECT 1 FROM import_rows h WHERE h.outcome = 'held' AND h.resolution IS NULL AND h.nhs_number = r.nhs_number) hasHeld,
              r.test_code testCode, r.test_name testName, r.comparator, r.value, r.unit, r.collected_at collectedAt, r.flag, r.notes, r.disputed,
              u.name reviewedBy, r.reviewed_at reviewedAt
       FROM results r JOIN patients p ON p.nhs_number = r.nhs_number LEFT JOIN users u ON u.id = r.reviewed_by
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY (r.reviewed_at IS NOT NULL AND r.disputed = 0),
                CASE r.flag WHEN 'critical' THEN 0 WHEN 'abnormal' THEN 1 ELSE 2 END, r.collected_at DESC`,
    ).all(...args) as any[];
    this.audit.log(user, 'VIEW_RESULTS', { resultIds: rows.map((r) => r.id), criticalOnly, searched: !!term });
    return rows.map(({ hash, ...r }) => ({ ...r, notes: JSON.parse(r.notes), range: rangeText(r.testCode), comments: this.comments.of(hash) }));
  }

  review(id: number, user: SessionUser) {
    if (id < 1) throw new BadRequestException();
    // single conditional update: two doctors clicking at once cannot overwrite each other
    const { changes } = this.db.prepare('UPDATE results SET reviewed_by = ?, reviewed_at = ? WHERE id = ? AND reviewed_at IS NULL')
      .run(user.id, new Date().toISOString(), id);
    if (!changes) {
      if (!this.db.prepare('SELECT 1 FROM results WHERE id = ?').get(id)) throw new NotFoundException('No such result');
      throw new ConflictException('Already reviewed');
    }
    this.audit.log(user, 'REVIEW_RESULT', { resultId: id });
    return { id };
  }
}

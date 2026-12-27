import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Inject, NotFoundException, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { AuditService, DB } from '../audit.service';
import { Roles } from '../auth/guard';
import type { Db } from '../db';
import { ImportsService } from '../imports/imports.service';

@Controller()
@Roles('DOCTOR')
export class ResultsController {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService, private readonly imports: ImportsService) {}

  /** POST, not GET: a patient's name or NHS number must never end up in a URL or access log. */
  @Post('results/search') @HttpCode(200)
  search(@Body() body: { criticalOnly?: boolean; patient?: string }, @Req() req: any) {
    const term = typeof body?.patient === 'string' ? body.patient.trim().slice(0, 100) : '';
    const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
    const digits = term.replace(/\s/g, '');
    const where: string[] = [];
    const args: string[] = [];
    if (body?.criticalOnly === true) where.push(`r.flag = 'critical'`);
    if (term) {
      where.push(`(p.name LIKE ? ESCAPE '\\' OR p.nhs_number = ?)`);
      args.push(like, digits);
    }
    const rows = this.db.prepare(
      `SELECT r.id, r.lab, p.name patientName, p.nhs_number nhsNumber, p.birth_date birthDate, p.identity_conflict identityConflict,
              EXISTS (SELECT 1 FROM import_rows h WHERE h.outcome = 'held' AND h.nhs_number = r.nhs_number) hasHeld,
              r.test_name testName, r.comparator, r.value, r.unit, r.collected_at collectedAt, r.flag, r.notes, r.disputed,
              u.name reviewedBy, r.reviewed_at reviewedAt
       FROM results r JOIN patients p ON p.nhs_number = r.nhs_number LEFT JOIN users u ON u.id = r.reviewed_by
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY (r.reviewed_at IS NOT NULL AND r.disputed = 0), CASE r.flag WHEN 'critical' THEN 0 WHEN 'abnormal' THEN 1 ELSE 2 END, r.collected_at DESC`,
    ).all(...args) as any[];
    this.audit.log(req.user, 'VIEW_RESULTS', { resultIds: rows.map((r) => r.id), criticalOnly: body?.criticalOnly === true, searched: !!term });
    return rows.map((r) => ({ ...r, notes: JSON.parse(r.notes) }));
  }

  @Post('results/:id/review') @HttpCode(200)
  review(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    if (id < 1) throw new BadRequestException();
    // single conditional update: two doctors clicking at once cannot overwrite each other
    const { changes } = this.db.prepare('UPDATE results SET reviewed_by = ?, reviewed_at = ? WHERE id = ? AND reviewed_at IS NULL')
      .run(req.user.id, new Date().toISOString(), id);
    if (!changes) {
      if (!this.db.prepare('SELECT 1 FROM results WHERE id = ?').get(id)) throw new NotFoundException('No such result');
      throw new ConflictException('Already reviewed');
    }
    this.audit.log(req.user, 'REVIEW_RESULT', { resultId: id });
    return { id };
  }

  /** Doctors must see held records: one of them may be a critical value. */
  @Get('held-results')
  held(@Req() req: any) {
    const rows = this.imports.reviewList(['held'], true);
    this.audit.log(req.user, 'VIEW_HELD_RESULTS', { rowIds: rows.map((r) => r.id) });
    return rows;
  }

  @Get('audit')
  auditLog(@Req() req: any) {
    this.audit.log(req.user, 'VIEW_AUDIT_LOG');
    return this.audit.recent();
  }
}

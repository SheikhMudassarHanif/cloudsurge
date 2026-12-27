import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { AuditService, DB } from '../core/audit.service';
import { transaction, type Db } from '../core/database';
import { nameKey } from '../domain/validation/fields';
import { checkRow } from '../domain/validation/check-row';
import type { CleanResult, SourceRow } from '../domain/types';
import { versions } from '../labs/lab-repository';
import { ImportsService } from './imports.service';

/** The record ID is not editable: it is how a result is traced back to the lab. */
const EDITABLE = ['nhsNumber', 'givenName', 'familyName', 'birthDate', 'testCode', 'value', 'unit', 'collected'] as const;

@Injectable()
export class ReviewService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly imports: ImportsService,
  ) {}

  /** A corrected row goes through the same checks as an upload. The original stays untouched. */
  correct(id: number, changes: unknown, reason: unknown, user: SessionUser) {
    const why = this.requireReason(reason);
    const row = this.openRow(id);
    const original: SourceRow = JSON.parse(row.source);
    const corrected: SourceRow = { ...original, shapeError: undefined };
    const edits: string[] = [];
    for (const field of EDITABLE) {
      const next = (changes as any)?.[field];
      if (typeof next !== 'string' || next.trim() === original[field].trim()) continue;
      corrected[field] = next.trim().slice(0, 100);
      edits.push(`${field} "${original[field]}" to "${corrected[field]}"`);
    }
    if (corrected.testCode !== original.testCode) corrected.testName = '';

    const { result, reasons } = checkRow(corrected, new Date().toISOString().slice(0, 10), this.labRules(row));
    if (!result) throw new BadRequestException(reasons.join('; '));
    this.assertCanImport(result);
    result.notes.push(`Corrected by ${user.name}: ${edits.join(', ') || 'accepted as received'}. Reason: ${why}`);

    transaction(this.db, () => {
      this.imports.insertResult(row.import_id, result, row.content_hash);
      this.close(row.content_hash, 'corrected', why, user);
    });
    this.audit.log(user, 'CORRECT_ROW', { rowId: id });
    return { id };
  }

  dismiss(id: number, reason: unknown, user: SessionUser) {
    const why = this.requireReason(reason);
    this.close(this.openRow(id).content_hash, 'dismissed', why, user);
    this.audit.log(user, 'DISMISS_ROW', { rowId: id });
    return { id };
  }

  /** The same version of the lab's rules that read the file. */
  private labRules(row: { import_id: number }) {
    const { lab, lab_version } = this.db.prepare('SELECT lab, lab_version FROM imports WHERE id = ?').get(row.import_id) as any;
    return versions(this.db, lab).find((v) => v.version === lab_version)!.config;
  }

  private requireReason(reason: unknown): string {
    if (typeof reason !== 'string' || reason.trim().length < 5) throw new BadRequestException('Give a reason (at least 5 characters)');
    return reason.trim().slice(0, 300);
  }

  private openRow(id: number) {
    const row = this.db.prepare('SELECT * FROM import_rows WHERE id = ?').get(id) as any;
    if (!row || row.outcome !== 'held') throw new NotFoundException('No such held row');
    if (row.resolution) throw new ConflictException('This row has already been resolved');
    return row;
  }

  private assertCanImport(r: CleanResult) {
    if (this.db.prepare('SELECT 1 FROM results WHERE lab = ? AND source_id = ?').get(r.lab, r.sourceId))
      throw new BadRequestException(`A result with ID ${r.sourceId} is already imported. Dismiss this row instead.`);
    const known = this.db.prepare('SELECT name, name_key, birth_date FROM patients WHERE nhs_number = ?').get(r.nhsNumber) as any;
    if (known && (known.name_key !== nameKey(r.patientName) || known.birth_date !== r.birthDate))
      throw new BadRequestException(`Does not match the patient on file: ${known.name}, born ${known.birth_date}`);
  }

  /** Also closes copies of the same record that arrived in repeat uploads. */
  private close(contentHash: string, resolution: 'corrected' | 'dismissed', reason: string, user: SessionUser) {
    this.db.prepare(
      `UPDATE import_rows SET resolution = ?, resolution_reason = ?, resolved_by = ?, resolved_at = ?
       WHERE content_hash = ? AND outcome = 'held' AND resolution IS NULL`,
    ).run(resolution, reason, user.id, new Date().toISOString(), contentHash);
  }
}

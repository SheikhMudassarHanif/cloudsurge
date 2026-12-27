import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { CommentsService } from '../comments/comments.service';
import { AuditService, DB } from '../core/audit.service';
import type { SessionUser } from '../auth/auth.service';
import { transaction, type Db } from '../core/database';
import type { LabConfig } from '../domain/lab-config';
import { checkRow } from '../domain/validation/check-row';
import { explainHeld } from '../domain/validation/explain';
import { nameKey, normaliseNhsNumber } from '../domain/validation/fields';
import { FileRejected, parseFile } from '../domain/parsing/parse-file';
import type { CleanResult, SourceRow } from '../domain/types';
import { activeLabs } from '../labs/lab-repository';

/** Hash of what the lab said about the record, ignoring where it sat in the file. */
const contentHash = ({ position, raw, ...content }: SourceRow) =>
  createHash('sha256').update(JSON.stringify(content)).digest('hex');

@Injectable()
export class ImportsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService,
    private readonly comments: CommentsService) {}

  importFile(
    fileName: string,
    buffer: Buffer,
    user: SessionUser,
    today = new Date().toISOString().slice(0, 10),
    labs = activeLabs(this.db),
  ) {
    let parsed;
    try {
      parsed = parseFile(buffer, labs.map((l) => l.config));
    } catch (e) {
      if (!(e instanceof FileRejected)) throw e;
      const summary = this.record(null, fileName, user, 0, e.message);
      this.audit.log(user, 'IMPORT_REJECTED', { importId: summary.id });
      return summary;
    }
    const { lab, rows } = parsed;
    const { version } = labs.find((l) => l.config === lab)!;
    const summary = transaction(this.db, () =>
      this.importRows(this.record(lab.code, fileName, user, rows.length, null, version).id, rows, today, lab));
    this.audit.log(user, 'IMPORT', summary);
    return { ...summary, lab: lab.code, error: null };
  }

  private record(lab: string | null, fileName: string, user: SessionUser, total: number, error: string | null = null, version: number | null = null) {
    const { lastInsertRowid } = this.db.prepare(
      'INSERT INTO imports (lab, lab_version, file_name, user_id, at, total, imported, held, duplicates, error) VALUES (?,?,?,?,?,?,0,0,0,?)',
    ).run(lab, version, fileName.slice(0, 200), user.id, new Date().toISOString(), total, error);
    return { id: Number(lastInsertRowid), lab, total, imported: 0, held: 0, duplicates: 0, error };
  }

  private importRows(importId: number, rows: SourceRow[], today: string, lab: LabConfig) {
    const counts = { imported: 0, held: 0, duplicates: 0 };

    // Look at the whole file first, so the outcome of a conflict does not depend on row order
    const versions = new Map<string, Set<string>>();
    const identities = new Map<string, Set<string>>();
    const add = (m: Map<string, Set<string>>, k: string, v: string) => m.set(k, (m.get(k) ?? new Set()).add(v));
    for (const row of rows) {
      add(versions, row.sourceId.trim(), contentHash(row));
      const checked = checkRow(row, today, lab).result;
      if (checked) add(identities, checked.nhsNumber, `${nameKey(checked.patientName)}|${checked.birthDate}`);
    }

    const seen = new Set<string>();
    for (const row of rows) {
      const sourceId = row.sourceId.trim();
      const hash = contentHash(row);
      const { result, reasons, possibleFlag } = checkRow(row, today, lab);
      let outcome: 'imported' | 'held' | 'duplicate' = result ? 'imported' : 'held';

      const existing = this.db.prepare('SELECT id, content_hash FROM results WHERE lab = ? AND source_id = ?')
        .get(row.lab, sourceId) as any;
      const identical = seen.has(hash) || existing?.content_hash === hash;
      seen.add(hash);

      if (sourceId && (versions.get(sourceId)!.size > 1)) {
        outcome = 'held';
        reasons.push(`Result ID ${sourceId} appears more than once with different contents`);
      } else if (identical) {
        outcome = 'duplicate';
        reasons.push('Exact duplicate of a record already received');
      } else if (existing) {
        outcome = 'held';
        reasons.push(`Result ID ${sourceId} was imported before with different contents`);
      }
      // a later, different version casts doubt on what is already on screen
      if (outcome === 'held' && existing && existing.content_hash !== hash) {
        this.db.prepare('UPDATE results SET disputed = 1 WHERE id = ?').run(existing.id);
      }

      if (outcome === 'imported' && result) {
        const conflict = this.identityProblem(result, identities);
        if (conflict) {
          outcome = 'held';
          reasons.push(conflict);
        }
      }

      if (outcome === 'imported' && result) this.insertResult(importId, result, hash);
      counts[outcome === 'duplicate' ? 'duplicates' : outcome] += 1;
      this.db.prepare(
        'INSERT INTO import_rows (import_id, position, outcome, source_id, nhs_number, content_hash, reasons, possible_flag, raw, source) VALUES (?,?,?,?,?,?,?,?,?,?)',
      ).run(importId, row.position, outcome, sourceId, normaliseNhsNumber(row.nhsNumber), hash, JSON.stringify(reasons),
        outcome === 'held' ? (result?.flag ?? possibleFlag ?? null) : null, JSON.stringify(row.raw), JSON.stringify(row));
    }
    this.db.prepare('UPDATE imports SET imported = ?, held = ?, duplicates = ? WHERE id = ?')
      .run(counts.imported, counts.held, counts.duplicates, importId);
    return { id: importId, total: rows.length, ...counts };
  }

  /** Same NHS number with a different name or birth date may be the wrong patient: never merge. */
  private identityProblem(r: CleanResult, inFile: Map<string, Set<string>>): string | null {
    const known = this.db.prepare('SELECT name_key, birth_date FROM patients WHERE nhs_number = ?')
      .get(r.nhsNumber) as any;
    const differsFromKnown = known && (known.name_key !== nameKey(r.patientName) || known.birth_date !== r.birthDate);
    if (!differsFromKnown && inFile.get(r.nhsNumber)!.size === 1) return null;
    if (known) this.db.prepare('UPDATE patients SET identity_conflict = 1 WHERE nhs_number = ?').run(r.nhsNumber);
    return 'Patient name or date of birth does not match other records for this NHS number';
  }

  insertResult(importId: number, r: CleanResult, hash: string) {
    this.db.prepare('INSERT OR IGNORE INTO patients (nhs_number, name, name_key, birth_date) VALUES (?,?,?,?)')
      .run(r.nhsNumber, r.patientName, nameKey(r.patientName), r.birthDate);
    this.db.prepare(
      `INSERT INTO results (import_id, lab, source_id, content_hash, nhs_number, test_code, test_name, comparator, value, unit,
        original_value, original_unit, collected_at, flag, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(importId, r.lab, r.sourceId, hash, r.nhsNumber, r.testCode, r.testName, r.comparator, r.value, r.unit,
      r.originalValue, r.originalUnit, r.collectedAt, r.flag, JSON.stringify(r.notes));
  }

  list() {
    return this.db.prepare(
      `SELECT i.id, i.lab, i.lab_version labVersion, i.file_name fileName, i.at, u.name uploadedBy, i.total, i.imported, i.held, i.duplicates, i.error
       FROM imports i JOIN users u ON u.id = i.user_id ORDER BY i.id DESC`).all();
  }

  /** Held and duplicate rows. `unique` collapses the same record uploaded several times. */
  reviewList(outcomes: ('held' | 'duplicate')[], unique = false) {
    const marks = outcomes.map(() => '?').join(',');
    const rows = this.db.prepare(
      `SELECT r.id, i.file_name fileName, i.lab, r.position, r.outcome, r.source_id sourceId, r.reasons,
              r.possible_flag possibleFlag, r.raw, r.source, r.content_hash hash,
              p.name knownName, p.birth_date knownBirthDate
       FROM import_rows r JOIN imports i ON i.id = r.import_id LEFT JOIN patients p ON p.nhs_number = r.nhs_number
       WHERE r.outcome IN (${marks}) AND r.resolution IS NULL
       ORDER BY (r.possible_flag = 'critical') DESC, r.id`).all(...outcomes) as any[];
    const seen = new Set<string>();
    return rows
      .filter((r) => !unique || (!seen.has(r.hash) && !!seen.add(r.hash)))
      .map(({ hash, ...r }) => {
        const source: SourceRow = JSON.parse(r.source);
        return {
          ...r, source, reasons: JSON.parse(r.reasons), raw: JSON.parse(r.raw),
          severityReason: explainHeld(source.testCode, source.value, source.unit),
          related: this.related(r.lab, r.sourceId, hash),
          comments: this.comments.of(hash),
        };
      });
  }

  /** What a person needs beside a held row: other versions of it, and what was already imported. */
  private related(lab: string, sourceId: string, hash: string): string[] {
    if (!sourceId) return [];
    const others = this.db.prepare(
      `SELECT r.position, r.source FROM import_rows r JOIN imports i ON i.id = r.import_id
       WHERE i.lab = ? AND r.source_id = ? AND r.content_hash <> ? GROUP BY r.content_hash`).all(lab, sourceId, hash) as any[];
    const imported = this.db.prepare('SELECT comparator, value, unit FROM results WHERE lab = ? AND source_id = ?').get(lab, sourceId) as any;
    return [
      ...others.map((o) => {
        const s: SourceRow = JSON.parse(o.source);
        return `Row ${o.position} has the same ID: ${s.testCode} ${s.value} ${s.unit}, collected ${s.collected}`;
      }),
      ...(imported ? [`Already imported under this ID: ${imported.comparator}${imported.value} ${imported.unit}`] : []),
    ];
  }
}

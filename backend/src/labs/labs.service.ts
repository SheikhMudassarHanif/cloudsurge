import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { CommentsService } from '../comments/comments.service';
import { AuditService, DB } from '../core/audit.service';
import { openDb, type Db } from '../core/database';
import { InvalidLabConfig, LabConfig, parseLabConfig } from '../domain/lab-config';
import { ImportsService } from '../imports/imports.service';
import { activeLabs, saveVersion, versions } from './lab-repository';

@Injectable()
export class LabsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  list() { return activeLabs(this.db); }

  versions(code: string) { return versions(this.db, code); }

  /**
   * Runs the real import pipeline against an empty throwaway database: nothing is saved,
   * and records already in the portal can neither hide nor leak into the outcome.
   */
  preview(input: unknown, sample: Buffer, user: SessionUser) {
    const config = this.parse(input);
    const scratch = openDb(':memory:');
    try {
      scratch.prepare(`INSERT INTO users (id, username, name, role, password_hash) VALUES (?,?,?,?,'')`)
        .run(user.id, user.username, user.name, user.role);
      const scratchAudit = new AuditService(scratch);
      const imports = new ImportsService(scratch, scratchAudit, new CommentsService(scratch, scratchAudit));
      const summary = imports.importFile('sample', sample, user, undefined, [{ config, version: 0 }]);
      const imported = scratch.prepare(
        `SELECT r.source_id sourceId, p.name patientName, p.birth_date birthDate, r.test_name testName,
                r.comparator, r.value, r.unit, r.collected_at collectedAt, r.flag
         FROM results r JOIN patients p ON p.nhs_number = r.nhs_number ORDER BY r.id`).all();
      this.audit.log(user, 'PREVIEW_LAB_CONFIG', { lab: config.code, total: summary.total });
      return { ...summary, config, rows: imported, problems: imports.reviewList(['held', 'duplicate']) };
    } finally {
      scratch.close();
    }
  }

  /** Publishing needs a sample that the new rules can actually read. */
  publish(input: unknown, sample: Buffer, user: SessionUser) {
    const { config, error, imported } = this.preview(input, sample, user);
    if (error) throw new BadRequestException(`Sample rejected: ${error}`);
    if (!imported) throw new BadRequestException('No row of the sample could be imported with these rules');
    this.assertDistinct(config);
    const version = saveVersion(this.db, config, user.username);
    this.audit.log(user, 'PUBLISH_LAB_CONFIG', { lab: config.code, version });
    return { code: config.code, version };
  }

  private parse(input: unknown): LabConfig {
    try {
      return parseLabConfig(input);
    } catch (e) {
      if (e instanceof InvalidLabConfig) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private assertDistinct(config: LabConfig) {
    const signature = (c: LabConfig) => JSON.stringify(c.csvHeader ?? [c.json?.matchPath, c.json?.matchValue]);
    const clash = activeLabs(this.db).find((l) => l.config.code !== config.code && signature(l.config) === signature(config));
    if (clash) throw new BadRequestException(`Lab ${clash.config.code} already uses this file layout`);
  }
}

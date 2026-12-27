import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { Roles } from '../auth/auth.guard';
import { CommentsService } from '../comments/comments.service';
import { AuditService } from '../core/audit.service';
import { ImportsService } from '../imports/imports.service';
import { ResultsService, SearchQuery } from './results.service';

@Controller()
@Roles('DOCTOR')
export class ResultsController {
  constructor(
    private readonly results: ResultsService,
    private readonly imports: ImportsService,
    private readonly audit: AuditService,
    private readonly comments: CommentsService,
  ) {}

  /** POST, not GET: a patient's name or NHS number must never end up in a URL or access log. */
  @Post('results/search') @HttpCode(200)
  search(@Body() query: SearchQuery, @Req() req: any) {
    return this.results.search(query, req.user);
  }

  @Post('results/:id/review') @HttpCode(200)
  review(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.results.review(id, req.user);
  }

  @Post('results/:id/comments') @HttpCode(200)
  comment(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Req() req: any) {
    return this.comments.add('results', id, body?.body, req.user);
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

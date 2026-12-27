import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CommentsService } from '../comments/comments.service';
import { AuditService } from '../core/audit.service';
import { Roles } from '../auth/auth.guard';
import { ImportsService } from './imports.service';
import { ReviewService } from './review.service';

@Controller('imports')
@Roles('LAB_STAFF')
export class ImportsController {
  constructor(
    private readonly imports: ImportsService,
    private readonly review: ReviewService,
    private readonly audit: AuditService,
    private readonly comments: CommentsService,
  ) {}

  @Post('rows/:id/correct') @HttpCode(200)
  correct(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Req() req: any) {
    return this.review.correct(id, body?.changes, body?.reason, req.user);
  }

  @Post('rows/:id/dismiss') @HttpCode(200)
  dismiss(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Req() req: any) {
    return this.review.dismiss(id, body?.reason, req.user);
  }

  @Post('rows/:id/comments') @HttpCode(200)
  comment(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Req() req: any) {
    return this.comments.add('import_rows', id, body?.body, req.user);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 1_000_000, files: 1 } })) // memory only, never written to disk
  upload(@UploadedFile() file: Express.Multer.File | undefined, @Req() req: any) {
    if (!file) throw new BadRequestException('Choose a file to upload');
    // multer decodes file names as latin1
    return this.imports.importFile(Buffer.from(file.originalname, 'latin1').toString('utf8'), file.buffer, req.user);
  }

  @Get()
  list() { return this.imports.list(); }

  @Get('review-list')
  reviewList(@Req() req: any) {
    const rows = this.imports.reviewList(['held', 'duplicate']);
    this.audit.log(req.user, 'VIEW_REVIEW_LIST', { rowIds: rows.map((r) => r.id) });
    return rows;
  }
}

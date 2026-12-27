import { BadRequestException, Controller, Get, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuditService } from '../core/audit.service';
import { Roles } from '../auth/auth.guard';
import { ImportsService } from './imports.service';

@Controller('imports')
@Roles('LAB_STAFF')
export class ImportsController {
  constructor(private readonly imports: ImportsService, private readonly audit: AuditService) {}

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

import { BadRequestException, Controller, Get, HttpCode, Param, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/auth.guard';
import { COLUMNS } from '../domain/lab-config';
import { REFERENCE, SUPPORTED_UNITS } from '../domain/validation/reference';
import { LabsService } from './labs.service';

const sampleUpload = () => FileInterceptor('file', { limits: { fileSize: 1_000_000, files: 1 } });

/** The multipart "config" field holds the draft as JSON text. */
function readDraft(req: any, file?: Express.Multer.File): [unknown, Buffer] {
  if (!file) throw new BadRequestException('Choose a sample file');
  try {
    return [JSON.parse(req.body.config), file.buffer];
  } catch {
    throw new BadRequestException('Missing or unreadable configuration');
  }
}

@Controller('labs')
@Roles('ADMIN')
export class LabsController {
  constructor(private readonly labs: LabsService) {}

  @Get()
  list() { return this.labs.list(); }

  /** What the form can choose from. Reference ranges are read-only here on purpose. */
  @Get('options')
  options() {
    return { columns: COLUMNS, units: SUPPORTED_UNITS, tests: [...REFERENCE.values()] };
  }

  @Get(':code/versions')
  versions(@Param('code') code: string) { return this.labs.versions(code); }

  @Post('preview') @HttpCode(200) @UseInterceptors(sampleUpload())
  preview(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    return this.labs.preview(...readDraft(req, file), req.user);
  }

  @Post() @UseInterceptors(sampleUpload())
  publish(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    return this.labs.publish(...readDraft(req, file), req.user);
  }
}

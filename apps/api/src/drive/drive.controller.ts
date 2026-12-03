import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Query,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import { Response, Request } from 'express';
import { Role, StorageBackend } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { DriveService } from './drive.service';
import { CleanupService } from './cleanup.service';
import { PosterBackfillService } from '../media/poster-backfill.service';

// A storage stream can fail after the response object is prepared (expired
// Telegram file reference, lost connection). Without this the request died as an
// opaque 500; answer with the upstream code while the headers are still unsent.
function failStream(res: Response, err: unknown): void {
  const anyErr = err as { errorMessage?: string; message?: string };
  const code = String(anyErr?.errorMessage || anyErr?.message || err || 'stream failed')
    .split('\n')[0]
    .slice(0, 140);
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.removeHeader('Content-Range');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(503).json({
    statusCode: 503,
    error: 'Service Unavailable',
    message: `The stored file could not be read (${code}).`,
  });
}

function getAccurateMimeType(ext: string, fallbackMime?: string): string {
  const cleanExt = (ext || '').toLowerCase().replace(/^\./, '');
  const mimeMap: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    txt: 'text/plain; charset=utf-8',
    log: 'text/plain; charset=utf-8',
    md: 'text/markdown; charset=utf-8',
    json: 'application/json; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    ts: 'text/plain; charset=utf-8',
    js: 'text/javascript; charset=utf-8',
    py: 'text/plain; charset=utf-8',
    html: 'text/html; charset=utf-8',
    css: 'text/css; charset=utf-8',
  };
  if (mimeMap[cleanExt]) return mimeMap[cleanExt];
  if (fallbackMime && fallbackMime !== 'application/octet-stream') return fallbackMime;
  return 'application/octet-stream';
}

@UseGuards(JwtAuthGuard)
@Controller('drive')
export class DriveController {
  constructor(
    private readonly driveService: DriveService,
    private readonly cleanupService: CleanupService,
    private readonly posterBackfill: PosterBackfillService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('folderId') folderId?: string,
    @Query('view') view?: any,
    @Query('search') search?: string,
    @Query('filterType') filterType?: any,
    @Query('sizeMin') sizeMin?: string,
    @Query('dateFilter') dateFilter?: any,
  ) {
    return this.driveService.listDrive(user.id, {
      folderId,
      view,
      search,
      filterType,
      sizeMin,
      dateFilter,
    });
  }

  @Get('items')
  listItems(
    @CurrentUser() user: AuthUser,
    @Query('folderId') folderId?: string,
    @Query('view') view?: any,
    @Query('search') search?: string,
    @Query('filterType') filterType?: any,
    @Query('sizeMin') sizeMin?: string,
    @Query('dateFilter') dateFilter?: any,
  ) {
    return this.driveService.listDrive(user.id, {
      folderId,
      view,
      search,
      filterType,
      sizeMin,
      dateFilter,
    });
  }

  @Get('camera-folder')
  getCameraFolder(@CurrentUser() user: AuthUser) {
    return this.driveService.getOrCreateCameraUploadsFolder(user.id);
  }

  @Get('camera-uploads-folder')
  getCameraUploadsFolder(@CurrentUser() user: AuthUser) {
    return this.driveService.getOrCreateCameraUploadsFolder(user.id);
  }

  @Post('folders')
  createFolder(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; parentId?: string; view?: string },
  ) {
    return this.driveService.createFolder(user.id, body.name, body.parentId, body.view);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (req, file, cb) => {
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          cb(null, `noor-upload-${uniqueSuffix}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
        },
      }),
      limits: {
        fileSize: 100 * 1024 * 1024 * 1024, // 100 GB Massive File Limit
      },
    }),
  )
  uploadFile(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('folderId') folderId?: string,
    @Body('backend') backend?: StorageBackend,
    @Body('view') view?: string,
  ) {
    return this.driveService.uploadFile(user.id, file, folderId, backend, view);
  }

  @Post('files/:id/replace')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (req, file, cb) => {
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          cb(null, `noor-replace-${uniqueSuffix}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
        },
      }),
      limits: {
        fileSize: 100 * 1024 * 1024 * 1024, // 100 GB Massive File Limit
      },
    }),
  )
  replaceFile(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('backend') backend?: StorageBackend,
  ) {
    return this.driveService.replaceFile(user.id, id, file, backend);
  }

  @Put('files/:id/content')
  updateTextContent(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body('content') content: string,
  ) {
    return this.driveService.updateTextContent(user.id, id, content);
  }

  @Get('files/:id/download')
  async downloadFile(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('inline') inline: string,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    const file = await this.driveService.getFileRecord(user.id, id);
    const totalSize = Number(file.sizeBytes);
    const disposition = inline === 'true' ? 'inline' : 'attachment';
    const accurateMime = getAccurateMimeType(
      file.extension || file.name.split('.').pop() || '',
      file.mimeType,
    );
    const safeAscii = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

    res.setHeader('Content-Type', accurateMime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    );

    const rangeHeader = req.headers.range;
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;

      if (isNaN(start) || start >= totalSize || (parts[1] && (isNaN(end) || end < start || end >= totalSize))) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.status(416).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', chunkSize.toString());
      if (inline === 'true') {
        res.setHeader('Cache-Control', 'private, max-age=3600');
      }

      const rangeStream = await this.driveService.getFileStream(file.storageObjectId, { start, end });
      rangeStream.on('error', (err: any) => failStream(res, err));
      req.on('close', () => {
        if (!res.writableEnded) {
          (rangeStream as any).destroy?.();
        }
      });
      rangeStream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', totalSize.toString());
    if (inline === 'true') {
      res.setHeader('Cache-Control', 'private, max-age=3600');
    }
    const fullStream = await this.driveService.getFileStream(file.storageObjectId);
    fullStream.on('error', (err: any) => failStream(res, err));
    req.on('close', () => {
      if (!res.writableEnded) {
        (fullStream as any).destroy?.();
      }
    });
    fullStream.pipe(res);
  }

  @Get('files/:id/poster')
  async getFilePoster(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const file = await this.driveService.getFileRecord(user.id, id);
    if (!file.posterStorageObjectId) {
      res.status(404).end();
      return;
    }
    const posterStream = await this.driveService.getFileStream(file.posterStorageObjectId);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    posterStream.on('error', (err: any) => failStream(res, err));
    posterStream.pipe(res);
  }

  @Post('cleanup/run')
  runManualCleanup(@CurrentUser() user: AuthUser) {
    return this.cleanupService.runCleanup();
  }

  @Get('storage/duplicates')
  getDuplicates(@CurrentUser() user: AuthUser) {
    return this.driveService.getDuplicates(user.id);
  }

  @Get('storage/large-files')
  getLargeFiles(
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: number,
  ) {
    return this.driveService.getLargeFiles(user.id, limit);
  }

  @Get('folders/:id/download')
  async downloadFolderZip(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    return this.driveService.streamFolderAsZip(user.id, id, res);
  }

  @Get('batch/download')
  async downloadBatchSelectionGet(
    @CurrentUser() user: AuthUser,
    @Query('fileIds') fileIdsStr: string,
    @Query('folderIds') folderIdsStr: string,
    @Res() res: Response,
  ) {
    const fileIds = fileIdsStr ? fileIdsStr.split(',').filter(Boolean) : [];
    const folderIds = folderIdsStr ? folderIdsStr.split(',').filter(Boolean) : [];
    return this.driveService.streamBatchSelectionAsZip(user.id, fileIds, folderIds, res);
  }

  @Post('batch/download')
  async downloadBatchSelectionPost(
    @CurrentUser() user: AuthUser,
    @Body('fileIds') fileIds: string[],
    @Body('folderIds') folderIds: string[],
    @Res() res: Response,
  ) {
    return this.driveService.streamBatchSelectionAsZip(
      user.id,
      fileIds || [],
      folderIds || [],
      res,
    );
  }

  @Patch(':type/:id/star')
  toggleStar(
    @CurrentUser() user: AuthUser,
    @Param('type') type: 'file' | 'folder',
    @Param('id') id: string,
  ) {
    return this.driveService.toggleStar(user.id, type, id);
  }

  @Patch(':type/:id/rename')
  renameItem(
    @CurrentUser() user: AuthUser,
    @Param('type') type: 'file' | 'folder',
    @Param('id') id: string,
    @Body('name') name: string,
  ) {
    return this.driveService.renameItem(user.id, type, id, name);
  }

  @Patch(':type/:id/move')
  moveItem(
    @CurrentUser() user: AuthUser,
    @Param('type') type: 'file' | 'folder',
    @Param('id') id: string,
    @Body('parentId') parentId: string | null,
  ) {
    return this.driveService.moveItem(user.id, type, id, parentId ?? null);
  }

  @Patch(':type/:id/trash')
  trashItem(
    @CurrentUser() user: AuthUser,
    @Param('type') type: 'file' | 'folder',
    @Param('id') id: string,
  ) {
    return this.driveService.trashItem(user.id, type, id);
  }

  @Patch(':type/:id/restore')
  restoreItem(
    @CurrentUser() user: AuthUser,
    @Param('type') type: 'file' | 'folder',
    @Param('id') id: string,
  ) {
    return this.driveService.restoreItem(user.id, type, id);
  }

  @Delete('files/:id')
  permanentlyDeleteFile(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.driveService.permanentlyDeleteFile(user.id, id);
  }

  @Delete('folders/:id')
  permanentlyDeleteFolder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.driveService.permanentlyDeleteFolder(user.id, id);
  }

  @Get('files/:id/versions')
  getFileVersions(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.driveService.getFileVersions(user.id, id);
  }

  @Post('files/:id/versions/:versionNumber/restore')
  restoreFileVersion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('versionNumber') versionNumber: string,
  ) {
    return this.driveService.restoreFileVersion(user.id, id, parseInt(versionNumber, 10));
  }

  @Post('vault/move-in')
  moveToVault(
    @CurrentUser() user: AuthUser,
    @Body('type') type: 'file' | 'folder',
    @Body('id') id: string,
  ) {
    return this.driveService.moveToVault(user.id, type, id);
  }

  @Post('vault/move-out')
  moveFromVault(
    @CurrentUser() user: AuthUser,
    @Body('type') type: 'file' | 'folder',
    @Body('id') id: string,
  ) {
    return this.driveService.moveFromVault(user.id, type, id);
  }

  @Get('vault/pin-status')
  getVaultPinStatus() {
    return this.driveService.getVaultPinStatus();
  }

  @Post('vault/request-pin-otp')
  requestVaultPinOtp(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.driveService.requestVaultPinOtp(user.email, {
      ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('vault/set-pin')
  setVaultPin(
    @CurrentUser() user: AuthUser,
    @Body('code') code: string,
    @Body('pin') pin: string,
    @Req() req: Request,
  ) {
    return this.driveService.setVaultPin(code, pin, user.email, {
      ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('vault/verify-pin')
  verifyVaultPin(
    @CurrentUser() user: AuthUser,
    @Body('pin') pin: string,
    @Req() req: Request,
  ) {
    return this.driveService.verifyVaultPin(pin, user.email, {
      ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Delete('trash/purge-expired')
  purgeExpiredTrash(@CurrentUser() user: AuthUser) {
    return this.driveService.purgeExpiredTrash(user.id);
  }

  @Delete('trash/empty')
  emptyTrash(@CurrentUser() user: AuthUser) {
    return this.driveService.emptyTrash(user.id);
  }

  @Post('bulk')
  bulkAction(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      action: 'trash' | 'restore' | 'delete' | 'move';
      items: { type: 'file' | 'folder'; id: string }[];
      targetFolderId?: string | null;
    },
  ) {
    return this.driveService.bulkAction(
      user.id,
      body.action,
      body.items || [],
      body.targetFolderId ?? null,
    );
  }

  @Get('storage/providers')
  getStorageProviders() {
    return this.driveService.getStorageProviders();
  }

  // Whether the vault can serve files right now, for the UI banner.
  @Get('health')
  getVaultHealth() {
    return this.driveService.getVaultHealth();
  }

  // One-off poster backfill for videos uploaded before poster extraction
  // existed. Runs inside the API so it reuses the Telegram session the vault
  // already holds; a separate CLI on another machine hits AUTH_KEY_DUPLICATED.
  @Post('maintenance/backfill-posters')
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  startPosterBackfill(
    @Body('limit') limit?: number,
    @Body('dryRun') dryRun?: boolean,
  ) {
    const parsedLimit = Number(limit);
    return this.posterBackfill.start({
      limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.floor(parsedLimit) : undefined,
      dryRun: dryRun === true,
    });
  }

  @Get('maintenance/backfill-posters')
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  getPosterBackfillStatus() {
    return this.posterBackfill.getStatus();
  }

  // Which instance answered, so two API instances sharing one Telegram session
  // (the cause of AUTH_KEY_DUPLICATED) become visible from outside.
  @Get('storage/deployment')
  getStorageDeployment() {
    return this.driveService.getStorageDeployment();
  }

  @Patch('storage/preferences')
  updateStoragePreferences(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      preferredStorageBackend: StorageBackend;
      telegramConsentGiven?: boolean;
      telegramChatTarget?: string;
    },
  ) {
    return this.driveService.updateStoragePreferences(user.id, body);
  }
}


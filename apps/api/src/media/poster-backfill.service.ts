import { Injectable, Logger } from '@nestjs/common';
import { StorageBackend } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { MediaProcessingService } from './media-processing.service';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pipeline } from 'stream/promises';

const VIDEO_EXTENSIONS = [
  'mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', '3gp', 'flv', 'wmv', 'ts',
];

export interface PosterBackfillOptions {
  /** How many videos to process in this run; omit for all of them. */
  limit?: number;
  /** Only list what would be processed. */
  dryRun?: boolean;
  /** Report each file as it is handled. */
  onProgress?: (line: string) => void;
}

export interface PosterBackfillSummary {
  candidates: number;
  processed: number;
  updated: number;
  skipped: number;
  failed: number;
  dryRun: boolean;
  failures: { name: string; error: string }[];
}

// A download that stops producing bytes is abandoned rather than left to
// wedge the run; the same for an ffmpeg pass that never exits.
const DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;
const FFMPEG_TIMEOUT_MS = 2 * 60 * 1000;
const STALE_RUN_MS = 60 * 60 * 1000;

export interface PosterBackfillState {
  running: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  summary: PosterBackfillSummary | null;
  error: string | null;
}

@Injectable()
export class PosterBackfillService {
  private readonly logger = new Logger(PosterBackfillService.name);
  private state: PosterBackfillState = {
    running: false,
    startedAt: null,
    finishedAt: null,
    summary: null,
    error: null,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly media: MediaProcessingService,
  ) {}

  getStatus(): PosterBackfillState {
    return this.state;
  }

  /**
   * Fire-and-forget variant for the admin endpoint: a large video takes long
   * enough that the HTTP request would time out, so the job keeps running and
   * the caller polls getStatus().
   */
  start(options: PosterBackfillOptions = {}) {
    if (this.state.running) {
      const startedAt = this.state.startedAt ? Date.parse(this.state.startedAt) : 0;
      const stale = !startedAt || Date.now() - startedAt > STALE_RUN_MS;
      if (!stale) {
        return { started: false, reason: 'already running', status: this.state };
      }
      this.logger.warn('Previous poster backfill looks stuck; starting a fresh run.');
    }
    this.state = {
      running: true,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      summary: null,
      error: null,
    };
    void this.run(options)
      .then((summary) => {
        this.state = { ...this.state, summary };
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(`Poster backfill failed: ${message}`);
        this.state = { ...this.state, error: message };
      })
      .finally(() => {
        this.state = {
          ...this.state,
          running: false,
          finishedAt: new Date().toISOString(),
        };
      });
    return { started: true, status: this.state };
  }

  async run(options: PosterBackfillOptions = {}): Promise<PosterBackfillSummary> {
    const emit = options.onProgress || ((line: string) => this.logger.log(line));
    const summary: PosterBackfillSummary = {
      candidates: 0,
      processed: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
      dryRun: !!options.dryRun,
      failures: [],
    };

    if (!options.dryRun && !this.media.isFfmpegAvailable()) {
      throw new Error(
        'ffmpeg is not available in this environment; poster extraction cannot run.',
      );
    }

    // Videos that were uploaded before poster extraction existed.
    const where = {
      posterStorageObjectId: null,
      isTrash: false,
      OR: [
        { mimeType: { startsWith: 'video/' } },
        { extension: { in: VIDEO_EXTENSIONS } },
      ],
    };

    summary.candidates = await this.prisma.file.count({ where });
    const files = await this.prisma.file.findMany({
      where,
      include: { storageObject: true },
      orderBy: { createdAt: 'asc' },
      ...(options.limit && options.limit > 0 ? { take: options.limit } : {}),
    });

    emit(
      `${summary.candidates} video(s) without a poster; ` +
        `${files.length} in this run${options.dryRun ? ' (dry run)' : ''}.`,
    );
    if (options.dryRun) {
      for (const file of files) {
        emit(`  would backfill: ${file.name} (${file.sizeBytes.toString()} bytes)`);
      }
      return summary;
    }

    for (const [index, file] of files.entries()) {
      summary.processed += 1;
      const label = `[${index + 1}/${files.length}] ${file.name}`;
      const videoPath = path.join(
        os.tmpdir(),
        `noor-backfill-${file.id}${path.extname(file.name) || '.bin'}`,
      );
      const posterPath = `${videoPath}.poster.jpg`;

      try {
        const stream = await this.storage.readFileStream(file.storageObjectId);
        const downloadTimer = setTimeout(() => {
          (stream as unknown as { destroy?: (err?: Error) => void }).destroy?.(
            new Error(`download timed out after ${DOWNLOAD_TIMEOUT_MS / 60000} min`),
          );
        }, DOWNLOAD_TIMEOUT_MS);
        try {
          await pipeline(stream as NodeJS.ReadableStream, fs.createWriteStream(videoPath));
        } finally {
          clearTimeout(downloadTimer);
        }

        const posterOk = await this.media.extractPoster(videoPath, posterPath);
        if (!posterOk) {
          summary.skipped += 1;
          emit(`${label}: no frame extracted, skipped`);
          continue;
        }

        const posterChecksum = await MediaProcessingService.sha256File(posterPath);
        const posterSize = (await fs.promises.stat(posterPath)).size;
        const backend = (file.storageObject?.backend ?? StorageBackend.LOCAL_DISK) as StorageBackend;

        // Re-use an existing object when the same clip was already processed.
        const existing = await this.prisma.storageObject.findFirst({
          where: { checksumSha256: posterChecksum, backend },
        });
        let posterStorageObjectId = existing?.id;
        if (!posterStorageObjectId) {
          const stored = await this.storage.storeFile(backend, {
            tempFilePath: posterPath,
            fileName: `.poster.${file.name}.jpg`,
            mimeType: 'image/jpeg',
            sizeBytes: posterSize,
            checksumSha256: posterChecksum,
            targetChatId: file.storageObject?.telegramChatId || undefined,
          });
          posterStorageObjectId = stored.storageObjectId;
        }

        await this.prisma.file.update({
          where: { id: file.id },
          data: { posterStorageObjectId },
        });
        summary.updated += 1;
        emit(`${label}: poster stored (${posterSize} bytes)`);
      } catch (err) {
        summary.failed += 1;
        const message = err instanceof Error ? err.message : String(err);
        summary.failures.push({ name: file.name, error: message.slice(0, 300) });
        emit(`${label}: FAILED ${message.slice(0, 160)}`);
      } finally {
        await fs.promises.unlink(videoPath).catch(() => {});
        await fs.promises.unlink(posterPath).catch(() => {});
      }
    }

    emit(
      `Done: ${summary.updated} updated, ${summary.skipped} skipped, ` +
        `${summary.failed} failed (of ${files.length} processed, ` +
        `${summary.candidates} candidate(s) had no poster).`,
    );
    return summary;
  }
}

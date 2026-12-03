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
  /** Called after each file so a long run can checkpoint its progress. */
  onCheckpoint?: (summary: PosterBackfillSummary) => Promise<void>;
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

// Render's free instance hibernates and restarts, which used to wipe the run
// state kept in memory: the status endpoint then said "never ran" and a second
// run looked fresh. The row in SystemSetting keeps it across restarts.
const STATE_KEY = 'poster_backfill_state';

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
  private stateLoaded = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly media: MediaProcessingService,
  ) {}

  /** The run state from this process, or the last one saved in the database. */
  async getStatus(): Promise<PosterBackfillState> {
    if (this.state.running) return this.state;
    await this.loadPersistedState();
    return this.state;
  }

  private async loadPersistedState(): Promise<void> {
    if (this.stateLoaded || this.state.running) return;
    this.stateLoaded = true;
    try {
      const row = await this.prisma.systemSetting.findUnique({ where: { key: STATE_KEY } });
      if (!row) return;
      const saved = JSON.parse(row.value) as Partial<PosterBackfillState>;
      if (!saved || typeof saved !== 'object') return;
      this.state = {
        running: !!saved.running,
        startedAt: saved.startedAt || null,
        finishedAt: saved.finishedAt || null,
        summary: saved.summary || null,
        error: saved.error || null,
      };
      if (this.state.running) {
        // Nobody in this process owns that run, so the instance that started
        // it was restarted mid-backfill. Free the lock and say why.
        this.state = {
          ...this.state,
          running: false,
          finishedAt: new Date().toISOString(),
          error: 'Interrupted by an API restart before it finished.',
        };
        await this.persistState();
      }
    } catch (err) {
      this.logger.warn(`Could not read saved poster backfill state: ${this.errMsg(err)}`);
    }
  }

  private async saveState(patch: Partial<PosterBackfillState>): Promise<void> {
    this.state = { ...this.state, ...patch };
    await this.persistState();
  }

  private async persistState(): Promise<void> {
    try {
      const value = JSON.stringify(this.state);
      await this.prisma.systemSetting.upsert({
        where: { key: STATE_KEY },
        create: { key: STATE_KEY, value },
        update: { value },
      });
    } catch (err) {
      // A failed checkpoint must not abort the run it is recording.
      this.logger.warn(`Could not save poster backfill state: ${this.errMsg(err)}`);
    }
  }

  private errMsg(err: unknown): string {
    return (err instanceof Error ? err.message : String(err)).slice(0, 200);
  }

  /**
   * Fire-and-forget variant for the admin endpoint: a large video takes long
   * enough that the HTTP request would time out, so the job keeps running and
   * the caller polls getStatus().
   */
  async start(options: PosterBackfillOptions = {}) {
    await this.loadPersistedState();
    if (this.state.running) {
      const startedAt = this.state.startedAt ? Date.parse(this.state.startedAt) : 0;
      const stale = !startedAt || Date.now() - startedAt > STALE_RUN_MS;
      if (!stale) {
        return { started: false, reason: 'already running', status: this.state };
      }
      this.logger.warn('Previous poster backfill looks stuck; starting a fresh run.');
    }
    this.stateLoaded = true;
    this.state = {
      running: true,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      summary: null,
      error: null,
    };
    await this.persistState();
    void this.run({
      ...options,
      // Checkpoint after every file so a hibernate mid-run still leaves the
      // counts (and failures) of the videos already handled.
      onCheckpoint: (summary) => this.saveState({ summary }),
    })
      .then(async (summary) => {
        await this.saveState({ summary });
      })
      .catch(async (err) => {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(`Poster backfill failed: ${message}`);
        await this.saveState({ error: message });
      })
      .finally(async () => {
        await this.saveState({ running: false, finishedAt: new Date().toISOString() });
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
        // Also runs for a skipped file, so the checkpoint tracks the counter.
        if (options.onCheckpoint) await options.onCheckpoint(summary).catch(() => {});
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

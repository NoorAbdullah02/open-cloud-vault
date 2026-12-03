import { Injectable, Logger } from '@nestjs/common';
import { execFileSync, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';

const VIDEO_MIME_PREFIX = 'video/';
const VIDEO_EXTENSIONS = new Set([
  'mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', '3gp', 'flv', 'wmv', 'ts',
]);
// Only the ISO-BMFF family understands -movflags +faststart; running ffmpeg on
// an mkv/webm/avi just burns a pass and produces no faststart box.
const FASTSTART_EXTENSIONS = new Set(['mp4', 'mov', 'm4v']);
// A card only paints a small thumbnail, so there is no point storing the full
// 4K frame (one was 305 KB at 2160x3840). Cap the longest edge; small clips
// keep their own size instead of being blown up to it.
const POSTER_MAX_EDGE = 1280;
const POSTER_SCALE_FILTER =
  `scale='min(${POSTER_MAX_EDGE},iw)':'min(${POSTER_MAX_EDGE},ih)'` +
  ':force_original_aspect_ratio=decrease';

@Injectable()
export class MediaProcessingService {
  private readonly logger = new Logger(MediaProcessingService.name);
  private ffmpegAvailable: boolean | null = null;
  private ffmpegPath: string | null = null;

  isVideo(mimeType: string, fileName: string): boolean {
    if (mimeType && mimeType.startsWith(VIDEO_MIME_PREFIX)) return true;
    const ext = path.extname(fileName).replace('.', '').toLowerCase();
    return VIDEO_EXTENSIONS.has(ext);
  }

  // Render's native Node runtime has no apt, so ffmpeg comes from the
  // ffmpeg-static package (a prebuilt binary installed with node_modules).
  // FFMPEG_PATH still wins so a custom image can point at its own build.
  resolveFfmpegPath(): string {
    if (this.ffmpegPath) return this.ffmpegPath;
    const candidates: string[] = [];
    if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const staticPath = require('ffmpeg-static') as string | null;
      if (typeof staticPath === 'string' && staticPath) candidates.push(staticPath);
    } catch {
      // package not installed: fall through to PATH lookup
    }
    candidates.push('ffmpeg');

    for (const candidate of candidates) {
      try {
        execFileSync(candidate, ['-version'], { stdio: 'ignore', timeout: 5000 });
        this.ffmpegPath = candidate;
        return candidate;
      } catch {
        // try the next candidate
      }
    }
    this.ffmpegPath = 'ffmpeg';
    return this.ffmpegPath;
  }

  canFaststart(mimeType: string, fileName: string): boolean {
    if (!this.isVideo(mimeType, fileName)) return false;
    const ext = path.extname(fileName).replace('.', '').toLowerCase();
    return FASTSTART_EXTENSIONS.has(ext);
  }

  isFfmpegAvailable(): boolean {
    if (this.ffmpegAvailable !== null) return this.ffmpegAvailable;
    try {
      execFileSync(this.resolveFfmpegPath(), ['-version'], { stdio: 'ignore', timeout: 5000 });
      this.ffmpegAvailable = true;
    } catch {
      this.ffmpegAvailable = false;
      this.logger.warn('ffmpeg not found; faststart remux and poster extraction disabled.');
    }
    return this.ffmpegAvailable;
  }

  getDiagnostics() {
    const available = this.isFfmpegAvailable();
    return {
      ffmpegAvailable: available,
      ffmpegPath: available ? this.resolveFfmpegPath() : null,
    };
  }

  async remuxFaststart(inputPath: string): Promise<string | null> {
    if (!this.isFfmpegAvailable()) return null;
    const outputPath = path.join(
      os.tmpdir(),
      `noor-faststart-${Date.now()}-${path.basename(inputPath)}`,
    );
    try {
      await this.runFfmpeg([
        '-y',
        '-i', inputPath,
        '-c', 'copy',
        '-movflags', '+faststart',
        outputPath,
      ]);
      const stat = await fs.promises.stat(outputPath);
      if (stat.size === 0) throw new Error('empty output');
      return outputPath;
    } catch (err) {
      this.logger.warn(`faststart remux failed for ${inputPath}: ${this.errMsg(err)}`);
      await fs.promises.unlink(outputPath).catch(() => {});
      return null;
    }
  }

  async extractPoster(inputPath: string, outputPath: string): Promise<boolean> {
    if (!this.isFfmpegAvailable()) return false;
    // Seek before -i (fast seek) and single-threaded: a 4K HEVC frame only
    // needs the keyframe it lands on, and the free Render instance has too
    // little RAM for a multi-threaded decode of the whole GOP. The scale
    // filter shrinks the decoded frame before it is encoded as a JPEG.
    for (const seek of ['0', '00:00:01']) {
      try {
        await this.runFfmpeg([
          '-y',
          '-threads', '1',
          '-ss', seek,
          '-i', inputPath,
          '-frames:v', '1',
          '-an',
          '-q:v', '3',
          '-vf', POSTER_SCALE_FILTER,
          outputPath,
        ]);
        const stat = await fs.promises.stat(outputPath);
        if (stat.size > 0) return true;
      } catch (err) {
        this.logger.warn(
          `poster extraction failed for ${inputPath} at ${seek}: ${this.errMsg(err)}`,
        );
      }
    }
    await fs.promises.unlink(outputPath).catch(() => {});
    return false;
  }

  private runFfmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const proc = spawn(this.resolveFfmpegPath(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      // ffmpeg can sit on a damaged or truncated input forever; do not let the
      // backfill (or an upload) hang on that single file.
      const killTimer = setTimeout(() => proc.kill('SIGKILL'), 2 * 60 * 1000);
      proc.stderr.on('data', (d: Buffer) => {
        stderr += d.toString();
      });
      proc.on('error', (err) => {
        clearTimeout(killTimer);
        reject(err);
      });
      proc.on('close', (code) => {
        clearTimeout(killTimer);
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`));
      });
    });
  }

  private errMsg(err: unknown): string {
    const e = err as { message?: string };
    return String(e?.message || err).slice(0, 200);
  }

  static async sha256File(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (d) => hash.update(d));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }
}

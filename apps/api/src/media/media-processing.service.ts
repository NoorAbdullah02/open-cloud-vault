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

@Injectable()
export class MediaProcessingService {
  private readonly logger = new Logger(MediaProcessingService.name);
  private ffmpegAvailable: boolean | null = null;

  isVideo(mimeType: string, fileName: string): boolean {
    if (mimeType && mimeType.startsWith(VIDEO_MIME_PREFIX)) return true;
    const ext = path.extname(fileName).replace('.', '').toLowerCase();
    return VIDEO_EXTENSIONS.has(ext);
  }

  isFfmpegAvailable(): boolean {
    if (this.ffmpegAvailable !== null) return this.ffmpegAvailable;
    try {
      execFileSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 5000 });
      this.ffmpegAvailable = true;
    } catch {
      this.ffmpegAvailable = false;
      this.logger.warn('ffmpeg not found; faststart remux and poster extraction disabled.');
    }
    return this.ffmpegAvailable;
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
    try {
      await this.runFfmpeg([
        '-y',
        '-i', inputPath,
        '-ss', '00:00:01',
        '-vframes', '1',
        '-q:v', '2',
        outputPath,
      ]);
      const stat = await fs.promises.stat(outputPath);
      return stat.size > 0;
    } catch (err) {
      this.logger.warn(`poster extraction failed for ${inputPath}: ${this.errMsg(err)}`);
      await fs.promises.unlink(outputPath).catch(() => {});
      return false;
    }
  }

  private runFfmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      proc.stderr.on('data', (d: Buffer) => {
        stderr += d.toString();
      });
      proc.on('error', reject);
      proc.on('close', (code) => {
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

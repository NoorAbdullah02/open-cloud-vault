/**
 * One-shot poster backfill for videos uploaded before poster extraction existed.
 *
 *   npm run media:backfill-posters --workspace=@noor-drive/api -- --dry-run
 *   npm run media:backfill-posters --workspace=@noor-drive/api -- --limit=5
 *
 * Needs the same env as the API (DATABASE_URL, Telegram credentials) and an
 * ffmpeg binary; downloads each video once, extracts one frame, stores the
 * JPEG, and links it to the file row.
 */
import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { AppModule } from '../app.module';
import { PosterBackfillService } from './poster-backfill.service';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function parseArgs(argv: string[]) {
  const options = { limit: undefined as number | undefined, dryRun: false, help: false };
  for (const arg of argv) {
    if (arg === '--dry-run' || arg === '-n') options.dryRun = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg.startsWith('--limit=')) {
      const value = Number(arg.split('=')[1]);
      if (!Number.isFinite(value) || value < 1) {
        throw new Error(`--limit must be a positive number, got "${arg}"`);
      }
      options.limit = Math.floor(value);
    } else {
      throw new Error(`Unknown argument "${arg}". Use --limit=N or --dry-run.`);
    }
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(
      [
        'Backfill video posters for existing vault files.',
        '',
        '  --dry-run      list the videos that would be processed, change nothing',
        '  --limit=N      process at most N videos (oldest first)',
        '',
        'Example: npm run media:backfill-posters -- --limit=10',
      ].join('\n'),
    );
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  try {
    const summary = await app.get(PosterBackfillService).run({
      ...options,
      onProgress: (line) => console.log(line),
    });
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(`Poster backfill failed: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});

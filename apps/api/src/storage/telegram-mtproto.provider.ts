import { Injectable, BadRequestException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { StorageBackend } from '@prisma/client';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { CustomFile } from 'telegram/client/uploads';
import { Readable, PassThrough } from 'stream';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import bigInt from 'big-integer';
import {
  GetObjectParams,
  IStorageProvider,
  PutObjectInput,
  StoredObjectResult,
} from './storage-provider.interface';

const TELEGRAM_SINGLE_PART_BYTES = 1800 * 1024 * 1024; // 1.8 GB safe chunk limit (Telegram limit is 2 GB)
const HEALTH_PROBE_TTL_MS = 60_000;
const HEALTH_PROBE_TIMEOUT_MS = 8_000;

export interface VaultHealth {
  status: 'ok' | 'degraded' | 'unconfigured';
  code: string | null;
  message: string | null;
}

// Telegram's error code decides what the user has to do next, so the health
// banner and the per-file error stay in sync by sharing this mapping.
function describeFailure(raw: string): { code: string; message: string } {
  if (raw.includes('AUTH_KEY_DUPLICATED')) {
    return {
      code: 'session_busy',
      message:
        'The Telegram session is open on another server, so the vault cannot read files. Stop the other API instance and retry.',
    };
  }
  if (/AUTH_KEY_UNREGISTERED|AUTH_KEY_INVALID|SESSION_REVOKED|USER_DEACTIVATED/.test(raw)) {
    return {
      code: 'session_invalid',
      message:
        'The Telegram vault session was signed out. Sign in again with scripts/telegram-auth.js --qr and update TELEGRAM_SESSION_STRING.',
    };
  }
  if (raw.includes('FLOOD_WAIT')) {
    return {
      code: 'rate_limited',
      message: 'Telegram is rate limiting file access. The vault works again in a few minutes.',
    };
  }
  return { code: 'unavailable', message: `The Telegram vault is unreachable (${raw}).` };
}

@Injectable()
export class TelegramMtprotoProvider implements IStorageProvider {
  readonly backend = StorageBackend.TELEGRAM_MTPROTO;
  private readonly logger = new Logger(TelegramMtprotoProvider.name);
  private client: TelegramClient | null = null;
  private connectPromise: Promise<TelegramClient> | null = null;
  private lastConnectError: string | null = null;
  private lastConnectedAt: string | null = null;
  private lastProbe: { at: number; code: string | null } | null = null;
  private probeInFlight: Promise<{ at: number; code: string | null }> | null = null;

  getConnectionState() {
    return {
      hasClient: Boolean(this.client),
      connected: Boolean(this.client && this.client.connected),
      lastConnectedAt: this.lastConnectedAt,
      lastConnectError: this.lastConnectError,
    };
  }

  // Probes the vault at most once per TTL, reusing the client that reads and
  // uploads already use, so a vault that is really down is detected on its own
  // without opening a Telegram connection on every poll.
  async getHealth(): Promise<VaultHealth> {
    if (!this.isConfigured()) {
      return {
        status: 'unconfigured',
        code: 'unconfigured',
        message: 'Telegram storage is not configured (TELEGRAM_* environment variables are missing).',
      };
    }
    const probe = await this.probeHealth();
    if (!probe.code) return { status: 'ok', code: null, message: null };
    return { status: 'degraded', ...describeFailure(probe.code) };
  }

  private async probeHealth(): Promise<{ at: number; code: string | null }> {
    if (this.lastProbe && Date.now() - this.lastProbe.at < HEALTH_PROBE_TTL_MS) {
      return this.lastProbe;
    }
    if (this.probeInFlight) return this.probeInFlight;

    this.probeInFlight = (async () => {
      let code: string | null = null;
      try {
        const client = await this.getClient();
        // A single small RPC proves the session is still authorised without
        // downloading anything.
        await this.withTimeout(client.getMe(), HEALTH_PROBE_TIMEOUT_MS, 'Telegram health probe');
      } catch (err) {
        // Connect failures arrive already mapped to a friendly 503, so the raw
        // code recorded by getClient is what the banner needs to explain it.
        const raw =
          err instanceof ServiceUnavailableException
            ? this.lastConnectError || 'unreachable'
            : this.getErrorMessage(err).split('\n')[0].slice(0, 120) || 'unreachable';

        // The probe never disconnects the shared client: an in-flight download,
        // preview or upload is streaming from it, and a health check must not
        // cut that off. Recovery stays with the read path that owns the request.
        if (raw.includes('timed out') && this.client?.connected) {
          // A deadline on a connection that is still up means a busy vault, not
          // a dead one, so keep the previous verdict rather than raising a false
          // alarm while a transfer is running.
          this.logger.warn(
            'Telegram health probe timed out on a busy connection; keeping the previous verdict',
          );
          code = this.lastProbe?.code ?? null;
        } else {
          code = raw;
          this.logger.warn(`Telegram health probe failed: ${code}`);
        }
      }
      this.lastProbe = { at: Date.now(), code };
      return this.lastProbe;
    })().finally(() => {
      this.probeInFlight = null;
    });

    return this.probeInFlight;
  }

  isConfigured(): boolean {
    return (
      process.env.TELEGRAM_ENABLED === 'true' &&
      process.env.TELEGRAM_USER_CONSENT === 'true' &&
      Boolean(process.env.TELEGRAM_API_ID) &&
      Boolean(process.env.TELEGRAM_API_HASH) &&
      Boolean(process.env.TELEGRAM_SESSION_STRING)
    );
  }

  private getErrorMessage(err: unknown): string {
    const anyErr = err as { errorMessage?: string; message?: string };
    return String(anyErr?.errorMessage || anyErr?.message || err || '');
  }

  private async withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
    let timer: NodeJS.Timeout;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)),
        ms,
      );
    });
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer!);
    }
  }

  // Telegram keeps one live connection per auth key. A second connection from
  // another IP is rejected with AUTH_KEY_DUPLICATED, which used to escape as a
  // bare 500 on download/preview requests.
  private isSessionConflict(err: unknown): boolean {
    return this.getErrorMessage(err).includes('AUTH_KEY_DUPLICATED');
  }

  private async disconnectQuietly(client: TelegramClient | null): Promise<void> {
    if (!client) return;
    try {
      await client.disconnect();
    } catch {
      // The stale socket is already gone; nothing left to clean up.
    }
  }

  private async resetClient(): Promise<void> {
    const stale = this.client;
    this.client = null;
    await this.disconnectQuietly(stale);
  }

  // Turn upstream Telegram failures into responses the UI can show instead of a
  // bare 500. The health endpoint has its own probe, so nothing is remembered here.
  private toStorageError(err: unknown): Error {
    if (err instanceof BadRequestException || err instanceof ServiceUnavailableException) {
      return err;
    }
    const raw = this.getErrorMessage(err).split('\n')[0].slice(0, 120) || 'unknown error';
    this.logger.error(`Telegram vault request failed: ${raw}`);
    return new ServiceUnavailableException(describeFailure(raw).message);
  }

  private async fetchMessages(
    client: TelegramClient,
    target: string,
    ids: number[],
  ): Promise<any[]> {
    try {
      return (await client.getMessages(target, { ids })) as any[];
    } catch (err) {
      if (this.isSessionConflict(err)) {
        throw this.toStorageError(err);
      }
      // A connection can report itself connected while its socket is already
      // dead; drop it and try once on a fresh one before failing.
      this.logger.warn(`Telegram getMessages failed (${this.getErrorMessage(err)}); reconnecting once`);
      await this.resetClient();
      const retryClient = await this.getClient();
      try {
        return (await retryClient.getMessages(target, { ids })) as any[];
      } catch (retryErr) {
        await this.resetClient();
        throw this.toStorageError(retryErr);
      }
    }
  }

  private async connectClient(): Promise<TelegramClient> {
    const apiId = parseInt(process.env.TELEGRAM_API_ID || '0', 10);
    const apiHash = process.env.TELEGRAM_API_HASH || '';
    const sessionString = process.env.TELEGRAM_SESSION_STRING || '';

    const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
      connectionRetries: 5,
      timeout: 30,
      floodSleepThreshold: 300,
      useWSS: false,
    });

    // 15-second connect timeout to prevent indefinite hangs
    try {
      await this.withTimeout(client.connect(), 15000, 'Telegram MTProto connect');
    } catch (err) {
      await this.disconnectQuietly(client);
      throw err;
    }

    return client;
  }

  private async getClient(): Promise<TelegramClient> {
    if (!this.isConfigured()) {
      throw new BadRequestException(
        'Telegram MTProto storage is not enabled or user consent has not been granted.',
      );
    }

    if (this.client && this.client.connected) {
      return this.client;
    }

    // One connect attempt at a time: two clients sharing the session string from
    // the same process fight over the same auth key.
    if (this.connectPromise) {
      return this.connectPromise;
    }

    // A session that is duplicated on another instance cannot be fixed by
    // retrying here, so fail fast with the mapped error instead of retrying.
    const attempt = (async (): Promise<TelegramClient> => {
      await this.resetClient();
      try {
        const client = await this.connectClient();
        this.client = client;
        this.lastConnectError = null;
        this.lastConnectedAt = new Date().toISOString();
        return client;
      } catch (err) {
        this.lastConnectError = this.getErrorMessage(err).split('\n')[0].slice(0, 160);
        this.logger.error(`Telegram connect failed: ${this.lastConnectError}`);
        throw this.toStorageError(err);
      }
    })();

    this.connectPromise = attempt.finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  async putObject(input: PutObjectInput): Promise<StoredObjectResult> {
    const client = await this.getClient();
    const target = input.targetChatId || process.env.TELEGRAM_TARGET_CHANNEL || 'me';

    // Timeout based on file size (minimum 35 seconds, or ~1MB/sec rate limit buffer)
    const timeoutMs = Math.max(35000, Math.ceil(input.sizeBytes / 25000) * 1000);

    // 1. Single Part Upload (if file is <= 1.8 GB)
    if (input.sizeBytes <= TELEGRAM_SINGLE_PART_BYTES) {
      this.logger.log(`Uploading single file "${input.fileName}" (${input.sizeBytes} bytes) to Telegram target: ${target}`);

      const filePayload = input.buffer
        ? new CustomFile(input.fileName, input.sizeBytes, '', input.buffer)
        : input.tempFilePath!;

      const sentMessage: any = await this.withTimeout(
        client.sendFile(target, {
          file: filePayload,
          forceDocument: true,
          caption: `NoorDrive | ${input.fileName} | sha256:${input.checksumSha256.slice(0, 16)}`,
        }),
        timeoutMs,
        'Telegram sendFile',
      );

      const msgId = sentMessage.id;
      return {
        backend: this.backend,
        objectKey: `tg:${target}:${msgId}`,
        telegramMessageId: msgId,
        telegramChatId: target,
      };
    }

    // 2. Multi-Part Auto-Chunking for Massive Files (5GB, 10GB, 20GB, 50GB+)
    const totalChunks = Math.ceil(input.sizeBytes / TELEGRAM_SINGLE_PART_BYTES);
    this.logger.log(
      `Auto-chunking massive file "${input.fileName}" (${input.sizeBytes} bytes) into ${totalChunks} parts for Telegram...`,
    );

    const chunkMessageIds: number[] = [];

    for (let i = 0; i < totalChunks; i++) {
      const start = i * TELEGRAM_SINGLE_PART_BYTES;
      const end = Math.min((i + 1) * TELEGRAM_SINGLE_PART_BYTES, input.sizeBytes);
      const partSize = end - start;
      const partSuffix = `part${(i + 1).toString().padStart(3, '0')}`;
      const tempChunkPath = path.join(
        os.tmpdir(),
        `noor-chunk-${Date.now()}-${i}-${path.basename(input.fileName)}`,
      );

      this.logger.log(`Preparing & uploading Part ${i + 1}/${totalChunks} (${partSize} bytes) to Telegram...`);

      if (input.tempFilePath) {
        await new Promise((resolve, reject) => {
          const readStream = fs.createReadStream(input.tempFilePath!, { start, end: end - 1 });
          const writeStream = fs.createWriteStream(tempChunkPath);
          readStream.pipe(writeStream);
          writeStream.on('finish', () => resolve(true));
          writeStream.on('error', reject);
        });
      } else if (input.buffer) {
        const slice = input.buffer.subarray(start, end);
        await fs.promises.writeFile(tempChunkPath, slice);
      }

      try {
        const sentMessage = await client.sendFile(target, {
          file: tempChunkPath,
          forceDocument: true,
          caption: `NoorDrive | ${input.fileName} (${partSuffix}) | sha256:${input.checksumSha256.slice(0, 16)}`,
        });
        chunkMessageIds.push(sentMessage.id);
      } finally {
        await fs.promises.unlink(tempChunkPath).catch(() => {});
      }
    }

    const multiMetadata = JSON.stringify({
      type: 'multipart',
      target,
      totalChunks,
      chunkMessageIds,
      sizeBytes: input.sizeBytes,
    });

    return {
      backend: this.backend,
      objectKey: multiMetadata,
      telegramMessageId: chunkMessageIds[0],
      telegramChatId: target,
    };
  }

  async getObjectStream(params: GetObjectParams): Promise<NodeJS.ReadableStream> {
    const client = await this.getClient();
    const defaultTarget = params.telegramChatId || process.env.TELEGRAM_TARGET_CHANNEL || 'me';

    // Check if multipart (Auto-Chunked 100GB+ Massive Files)
    if (params.objectKey && params.objectKey.startsWith('{')) {
      try {
        const meta = JSON.parse(params.objectKey);
        if (meta.type === 'multipart' && Array.isArray(meta.chunkMessageIds)) {
          const target = meta.target || defaultTarget;
          const chunkMessageIds: number[] = meta.chunkMessageIds;
          const passThrough = new PassThrough();
          let isAborted = false;
          passThrough.on('close', () => { isAborted = true; });
          passThrough.on('error', () => { isAborted = true; });

          const totalBytes: number = meta.sizeBytes || chunkMessageIds.length * TELEGRAM_SINGLE_PART_BYTES;
          const start = params.range ? Math.max(0, params.range.start) : 0;
          const end = params.range && params.range.end !== undefined
            ? Math.min(totalBytes - 1, params.range.end)
            : totalBytes - 1;
          const requestedBytes = end - start + 1;

          const firstChunkIdx = Math.floor(start / TELEGRAM_SINGLE_PART_BYTES);
          const firstChunkOffset = start % TELEGRAM_SINGLE_PART_BYTES;
          const lastChunkIdx = Math.min(chunkMessageIds.length - 1, Math.floor(end / TELEGRAM_SINGLE_PART_BYTES));

          (async () => {
            try {
              let sentBytes = 0;
              for (let i = firstChunkIdx; i <= lastChunkIdx; i++) {
                if (isAborted || passThrough.destroyed) break;
                const msgId = chunkMessageIds[i];
                const messages = await this.fetchMessages(client, target, [msgId]);
                const message = messages[0];
                if (!message || !message.media) {
                  throw new BadRequestException(`Chunk part ${i + 1} not found in Telegram vault`);
                }

                const chunkStartOffset = i === firstChunkIdx ? firstChunkOffset : 0;
                const alignedStart = chunkStartOffset - (chunkStartOffset % 4096);
                const leadingSkip = chunkStartOffset - alignedStart;

                let chunkSent = 0;
                for await (const chunk of client.iterDownload({
                  file: message.media,
                  offset: bigInt(alignedStart),
                  requestSize: 512 * 1024,
                })) {
                  if (isAborted || passThrough.destroyed) break;
                  let bufferChunk = chunk as Buffer;
                  if (leadingSkip > 0 && chunkSent === 0) {
                    bufferChunk = bufferChunk.subarray(leadingSkip);
                  }
                  if (sentBytes + bufferChunk.length > requestedBytes) {
                    bufferChunk = bufferChunk.subarray(0, requestedBytes - sentBytes);
                  }
                  sentBytes += bufferChunk.length;
                  chunkSent += bufferChunk.length;

                  const canContinue = passThrough.write(bufferChunk);
                  if (!canContinue) {
                    await new Promise((resolve) => passThrough.once('drain', resolve));
                  }
                  if (sentBytes >= requestedBytes) break;
                }
                if (sentBytes >= requestedBytes) break;
              }
              if (!isAborted && !passThrough.destroyed) {
                passThrough.end();
              }
            } catch (err) {
              passThrough.destroy(err as Error);
            }
          })();

          return passThrough;
        }
      } catch (e: any) {
        this.logger.error(`Failed to parse multipart objectKey: ${e.message}`);
      }
    }

    // Standard single file stream
    if (!params.telegramMessageId) {
      throw new BadRequestException('Missing Telegram message ID for retrieval');
    }

    const messages = await this.fetchMessages(client, defaultTarget, [params.telegramMessageId]);

    const message = messages[0];
    if (!message || !message.media) {
      throw new BadRequestException('File not found in Telegram vault');
    }

    const start = params.range ? Math.max(0, params.range.start) : 0;
    const requestedBytes = params.range ? params.range.end - start + 1 : undefined;

    // High performance streaming: Use iterDownload for instant chunk delivery & range streaming
    try {
      const passThrough = new PassThrough();
      let isAborted = false;
      passThrough.on('close', () => { isAborted = true; });
      passThrough.on('error', () => { isAborted = true; });

      // 4096 is MIN_CHUNK_SIZE for GramJS offset alignment
      const alignedStart = start - (start % 4096);
      const leadingSkip = start - alignedStart;

      (async () => {
        try {
          let sentBytes = 0;
          for await (const chunk of client.iterDownload({
            file: message.media,
            offset: bigInt(alignedStart),
            requestSize: 512 * 1024,
          })) {
            if (isAborted || passThrough.destroyed) {
              break;
            }
            let bufferChunk: Buffer = chunk as Buffer;
            if (leadingSkip > 0 && sentBytes === 0) {
              bufferChunk = bufferChunk.subarray(leadingSkip);
            }
            if (requestedBytes !== undefined) {
              const remaining = requestedBytes - sentBytes;
              if (remaining <= 0) break;
              if (bufferChunk.length > remaining) {
                bufferChunk = bufferChunk.subarray(0, remaining);
              }
            }
            sentBytes += bufferChunk.length;
            const canContinue = passThrough.write(bufferChunk);
            if (!canContinue) {
              await new Promise((resolve) => passThrough.once('drain', resolve));
            }
            if (requestedBytes !== undefined && sentBytes >= requestedBytes) {
              break;
            }
          }
          passThrough.end();
        } catch (streamErr) {
          this.logger.warn(`iterDownload streaming failed, falling back to downloadMedia: ${streamErr}`);
          try {
            const buffer = (await client.downloadMedia(message, {})) as Buffer;
            if (params.range) {
              const subStart = Math.max(0, params.range.start);
              const subEnd = Math.min(buffer.length - 1, params.range.end);
              passThrough.end(buffer.subarray(subStart, subEnd + 1));
            } else {
              passThrough.end(buffer);
            }
          } catch (fallbackErr) {
            passThrough.destroy(fallbackErr as Error);
          }
        }
      })();

      return passThrough;
    } catch (e: any) {
      this.logger.warn(`Could not start iterDownload stream: ${e.message}, falling back to downloadMedia`);
      const buffer = (await client.downloadMedia(message, {})) as Buffer;
      if (params.range) {
        const subStart = Math.max(0, params.range.start);
        const subEnd = Math.min(buffer.length - 1, params.range.end);
        return Readable.from(buffer.subarray(subStart, subEnd + 1));
      }
      return Readable.from(buffer);
    }
  }

  async deleteObject(params: GetObjectParams): Promise<void> {
    const client = await this.getClient();
    const target = params.telegramChatId || process.env.TELEGRAM_TARGET_CHANNEL || 'me';

    if (params.objectKey && params.objectKey.startsWith('{')) {
      try {
        const meta = JSON.parse(params.objectKey);
        if (meta.type === 'multipart' && Array.isArray(meta.chunkMessageIds)) {
          await client.deleteMessages(meta.target || target, meta.chunkMessageIds, { revoke: true });
          return;
        }
      } catch {}
    }

    if (!params.telegramMessageId) return;
    await client.deleteMessages(target, [params.telegramMessageId], { revoke: true });
  }
}


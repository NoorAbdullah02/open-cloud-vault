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

@Injectable()
export class TelegramMtprotoProvider implements IStorageProvider {
  readonly backend = StorageBackend.TELEGRAM_MTPROTO;
  private readonly logger = new Logger(TelegramMtprotoProvider.name);
  private client: TelegramClient | null = null;
  private connectPromise: Promise<TelegramClient> | null = null;
  private lastConnectError: string | null = null;
  private lastConnectedAt: string | null = null;

  getConnectionState() {
    return {
      hasClient: Boolean(this.client),
      connected: Boolean(this.client && this.client.connected),
      lastConnectedAt: this.lastConnectedAt,
      lastConnectError: this.lastConnectError,
    };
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
  // bare 500, and keep the error code so a broken file is identifiable.
  private toStorageError(err: unknown): Error {
    if (this.isSessionConflict(err)) {
      return new ServiceUnavailableException(
        'The Telegram vault session is busy in another instance, so files cannot be read right now. Stop any other API using this session and retry.',
      );
    }
    if (err instanceof BadRequestException || err instanceof ServiceUnavailableException) {
      return err;
    }
    const code = this.getErrorMessage(err) || 'unknown error';
    const short = code.split('\n')[0].slice(0, 120);
    this.logger.error(`Telegram vault read failed: ${short}`);
    return new ServiceUnavailableException(`Telegram vault could not read this file (${short}).`);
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
    const connectPromise = client.connect();
    let connectTimer: NodeJS.Timeout;
    const timeoutPromise = new Promise<never>((_, reject) => {
      connectTimer = setTimeout(
        () => reject(new Error('Telegram MTProto connect timed out after 15s')),
        15000,
      );
    });

    try {
      await Promise.race([connectPromise, timeoutPromise]);
    } catch (err) {
      await this.disconnectQuietly(client);
      throw err;
    } finally {
      clearTimeout(connectTimer!);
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

    const attempt = (async (): Promise<TelegramClient> => {
      await this.disconnectQuietly(this.client);
      this.client = null;

      let lastError: unknown = new Error('Telegram MTProto connection failed');
      for (let attemptNumber = 1; attemptNumber <= 2; attemptNumber++) {
        try {
          const client = await this.connectClient();
          this.client = client;
          this.lastConnectError = null;
          this.lastConnectedAt = new Date().toISOString();
          return client;
        } catch (err) {
          lastError = err;
          this.lastConnectError = this.getErrorMessage(err).split('\n')[0].slice(0, 160);
          if (this.isSessionConflict(err) && attemptNumber < 2) {
            this.logger.warn(
              'Telegram session is already in use elsewhere (AUTH_KEY_DUPLICATED); retrying with a fresh connection',
            );
            await new Promise((resolve) => setTimeout(resolve, 1500));
            continue;
          }
          break;
        }
      }

      if (this.isSessionConflict(lastError)) {
        this.logger.error(
          'Telegram session stays duplicated: another instance is using the same TELEGRAM_SESSION_STRING.',
        );
        throw new ServiceUnavailableException(
          'The Telegram vault session is busy in another instance, so files cannot be read right now. Stop any other API using this session and retry.',
        );
      }

      throw lastError;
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

      let sendTimer: NodeJS.Timeout;
      const sendPromise = client.sendFile(target, {
        file: filePayload,
        forceDocument: true,
        caption: `NoorDrive | ${input.fileName} | sha256:${input.checksumSha256.slice(0, 16)}`,
      });
      const timeoutSend = new Promise<never>((_, reject) => {
        sendTimer = setTimeout(
          () => reject(new Error(`Telegram sendFile timed out after ${Math.round(timeoutMs / 1000)}s`)),
          timeoutMs,
        );
      });

      const sentMessage: any = await Promise.race([sendPromise, timeoutSend]).finally(() => {
        clearTimeout(sendTimer!);
      });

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


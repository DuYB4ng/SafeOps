import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { v7 as uuidv7 } from 'uuid';
import {
  isEvidenceMime,
  MAX_EVIDENCE_BYTES,
  validateEvidence,
  type EvidenceFile,
} from './evidence-image';

@Injectable()
export class UploadsService implements OnModuleDestroy {
  private readonly logger = new Logger(UploadsService.name);
  private readonly client?: S3Client;
  private readonly bucket?: string;

  constructor(config: ConfigService) {
    const accountId = config.get<string>('R2_ACCOUNT_ID')?.trim();
    const accessKeyId = config.get<string>('R2_ACCESS_KEY_ID')?.trim();
    const secretAccessKey = config.get<string>('R2_SECRET_ACCESS_KEY')?.trim();
    const bucket = config.get<string>('R2_BUCKET_NAME')?.trim();
    if (accountId && accessKeyId && secretAccessKey && bucket) {
      this.bucket = bucket;
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
    }
  }

  onModuleDestroy(): void {
    this.client?.destroy();
  }

  async create(ownerId: string, upload: EvidenceFile | undefined) {
    const file = validateEvidence(upload);
    const client = this.getClient();
    const id = uuidv7();
    const originalName =
      file.originalname.replaceAll('\\', '/').split('/').pop()?.trim().slice(0, 255) || 'image';

    const startedAt = performance.now();
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: this.key(ownerId, id),
          Body: file.buffer,
          ContentLength: file.buffer.length,
          ContentType: file.mimetype,
          Metadata: { 'original-name-base64': Buffer.from(originalName).toString('base64') },
        }),
        { abortSignal: AbortSignal.timeout(15_000) },
      );
    } catch (error) {
      this.logStorageFailure('uploadImage', startedAt, error);
      throw new ServiceUnavailableException('Image storage is temporarily unavailable.');
    }

    return {
      id,
      filePath: `/api/v1/uploads/${id}`,
      originalName,
      fileSize: file.buffer.length,
      mimeType: file.mimetype,
    };
  }

  async read(ownerId: string, id: string): Promise<StreamableFile> {
    const client = this.getClient();
    const startedAt = performance.now();
    try {
      const result = await client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: this.key(ownerId, id) }),
        {
          abortSignal: AbortSignal.timeout(15_000),
        },
      );
      if (!(result.Body instanceof Readable) || !isEvidenceMime(result.ContentType)) {
        if (result.Body instanceof Readable) result.Body.destroy();
        throw new ServiceUnavailableException();
      }
      return new StreamableFile(result.Body, {
        type: result.ContentType,
        length: result.ContentLength,
      });
    } catch (error) {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
        throw new NotFoundException('Image not found.');
      }
      this.logStorageFailure('readImage', startedAt, error);
      throw new ServiceUnavailableException('Image storage is temporarily unavailable.');
    }
  }

  // Shared by Alert intake and Dispatch evidence; metadata always comes from storage.
  async describeOwned(ownerId: string, id: string) {
    const client = this.getClient();
    const startedAt = performance.now();
    try {
      const { ContentType, ContentLength, Metadata } = await client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: this.key(ownerId, id) }),
        { abortSignal: AbortSignal.timeout(15_000) },
      );
      if (
        !isEvidenceMime(ContentType) ||
        !Number.isInteger(ContentLength) ||
        ContentLength === undefined ||
        ContentLength <= 0 ||
        ContentLength > MAX_EVIDENCE_BYTES
      )
        throw new ServiceUnavailableException('Invalid stored image metadata');
      if (!Metadata?.['original-name-base64']) throw new NotFoundException('Image not found.');
      return {
        id,
        filePath: `/api/v1/uploads/${id}`,
        originalName: Buffer.from(Metadata['original-name-base64'], 'base64')
          .toString('utf8')
          .replaceAll('\u0000', '')
          .slice(0, 255),
        fileSize: ContentLength,
        mimeType: ContentType,
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404)
      ) {
        throw new NotFoundException('Image not found.');
      }
      this.logStorageFailure('readImageMetadata', startedAt, error);
      throw new ServiceUnavailableException('Image storage is temporarily unavailable.');
    }
  }

  private logStorageFailure(
    operation: 'uploadImage' | 'readImage' | 'readImageMetadata',
    startedAt: number,
    error: unknown,
  ): void {
    const statusCode =
      error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
    const errorCode =
      error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)
        ? 'TIMEOUT'
        : 'STORAGE_REQUEST_FAILED';
    this.logger.warn(
      {
        provider: 'Cloudflare R2',
        operation,
        durationMs: Math.round(performance.now() - startedAt),
        statusCode,
        errorCode,
      },
      'External service request failed',
    );
  }

  private getClient(): S3Client {
    if (!this.client) throw new ServiceUnavailableException('Image storage is not configured.');
    return this.client;
  }

  private key(ownerId: string, id: string): string {
    return `evidence/${ownerId}/${id}`;
  }
}

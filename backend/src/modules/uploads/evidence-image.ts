import { BadRequestException } from '@nestjs/common';

export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

export interface EvidenceFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

export function isEvidenceMime(value: string | undefined): value is string {
  return value === 'image/jpeg' || value === 'image/png' || value === 'image/webp';
}

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function detectMime(bytes: Buffer): string | undefined {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(pngSignature)) {
    return 'image/png';
  }
  if (
    bytes.length >= 20 &&
    bytes.toString('latin1', 0, 4) === 'RIFF' &&
    bytes.toString('latin1', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('latin1', 12, 16))
  ) {
    return 'image/webp';
  }
}

export function validateEvidence(file: EvidenceFile | undefined): EvidenceFile {
  if (!file || file.buffer.length === 0 || file.buffer.length > MAX_EVIDENCE_BYTES) {
    throw new BadRequestException('A single image up to 5 MiB is required.');
  }
  if (!isEvidenceMime(file.mimetype) || detectMime(file.buffer) !== file.mimetype) {
    throw new BadRequestException('The image content must match its JPEG, PNG or WebP MIME type.');
  }
  return file;
}

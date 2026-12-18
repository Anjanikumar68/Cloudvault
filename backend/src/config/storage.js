import path from 'node:path';
import { fileURLToPath } from 'node:url';
import env from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ALLOWED_EXTENSION_MIMES = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/pjpeg'],
  jpeg: ['image/jpeg', 'image/pjpeg'],
  webp: ['image/webp'],
  txt: ['text/plain'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ppt: ['application/vnd.ms-powerpoint'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
};

export const PREVIEWABLE_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const storageConfig = {
  provider: env.storageProvider || 'local',
  localBaseDir: path.resolve(__dirname, '../../storage/uploads'),
  maxFileSizeMb: env.maxFileSizeMb > 0 ? env.maxFileSizeMb : 10,
  get maxFileSizeBytes() {
    return this.maxFileSizeMb * 1024 * 1024;
  },
  maxFilesPerUpload: 10,
  allowedExtensionMimes: ALLOWED_EXTENSION_MIMES,
  s3: {
    region: env.awsRegion,
    bucket: env.awsS3Bucket,
    accessKeyId: env.awsAccessKeyId,
    secretAccessKey: env.awsSecretAccessKey,
  },
};

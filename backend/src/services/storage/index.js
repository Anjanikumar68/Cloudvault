import { storageConfig } from '../../config/storage.js';
import { LocalStorageProvider } from './LocalStorageProvider.js';
import { S3StorageProvider } from './S3StorageProvider.js';

let activeProvider = null;

/**
 * Returns the configured storage provider instance.
 */
export function getStorageProvider() {
  if (!activeProvider) {
    if (storageConfig.provider === 'local') {
      activeProvider = new LocalStorageProvider(storageConfig.localBaseDir);
    } else if (storageConfig.provider === 's3') {
      activeProvider = new S3StorageProvider(storageConfig.s3);
    } else {
      throw new Error(`Unsupported storage provider: ${storageConfig.provider}`);
    }
  }

  return activeProvider;
}
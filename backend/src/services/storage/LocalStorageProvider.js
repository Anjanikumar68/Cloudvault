import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { StorageProvider } from './StorageProvider.js';

const SAFE_STORAGE_KEY_REGEX = /^[a-f0-9-]+(\.[a-z0-9]+)?$/i;

/**
 * Local disk storage implementation stored outside any public/static directory.
 */
export class LocalStorageProvider extends StorageProvider {
  constructor(baseDir) {
    super();
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  getUploadDirectory() {
    fs.mkdirSync(this.baseDir, { recursive: true });
    return this.baseDir;
  }

  generateStorageKey(extension = '') {
    const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const id = crypto.randomUUID();
    return cleanExt ? `${id}.${cleanExt}` : id;
  }

  _resolveSafePath(storageKey) {
    if (typeof storageKey !== 'string' || !SAFE_STORAGE_KEY_REGEX.test(storageKey)) {
      throw new Error('Invalid storage key format.');
    }

    const resolved = path.resolve(this.baseDir, storageKey);
    const expectedPrefix = `${this.baseDir}${path.sep}`;
    if (!resolved.startsWith(expectedPrefix)) {
      throw new Error('Unsafe storage path resolution attempted.');
    }

    return resolved;
  }

  async resolveDownloadPath(storageKey) {
    return this._resolveSafePath(storageKey);
  }

  async fileExists(storageKey) {
    try {
      const targetPath = this._resolveSafePath(storageKey);
      const stats = await fsPromises.stat(targetPath);
      return stats.isFile();
    } catch {
      return false;
    }
  }

  async createReadStream(storageKey) {
    const targetPath = this._resolveSafePath(storageKey);
    return fs.createReadStream(targetPath);
  }

  async deleteFile(storageKey) {
    const targetPath = this._resolveSafePath(storageKey);
    try {
      await fsPromises.unlink(targetPath);
      return true;
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
  }
}

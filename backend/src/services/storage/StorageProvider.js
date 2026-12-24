/**
 * Abstract storage provider contract.
 * Future providers (such as S3StorageProvider) implement this interface
 * without requiring controller changes.
 */
export class StorageProvider {
  getUploadDirectory() {
    throw new Error('getUploadDirectory() must be implemented by storage provider.');
  }

  generateStorageKey(_extension) {
    throw new Error('generateStorageKey() must be implemented by storage provider.');
  }

  async resolveDownloadPath(_storageKey) {
    throw new Error('resolveDownloadPath() must be implemented by storage provider.');
  }

  async fileExists(_storageKey) {
    throw new Error('fileExists() must be implemented by storage provider.');
  }

  async createReadStream(_storageKey) {
    throw new Error('createReadStream() must be implemented by storage provider.');
  }

  async deleteFile(_storageKey) {
    throw new Error('deleteFile() must be implemented by storage provider.');
  }

  async uploadFile(_payload) {
    throw new Error('uploadFile() must be implemented by storage provider.');
  }
}

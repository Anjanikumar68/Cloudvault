import crypto from 'node:crypto';
import {
    DeleteObjectCommand,
    GetObjectCommand,
    HeadObjectCommand,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';
import { StorageProvider } from './StorageProvider.js';

/**
 * AWS S3 storage provider implementing the StorageProvider interface.
 */
export class S3StorageProvider extends StorageProvider {
    constructor({ region, bucket, accessKeyId, secretAccessKey }) {
        super();
        if (!region || !bucket) {
            throw new Error('AWS_REGION and AWS_S3_BUCKET are required when STORAGE_PROVIDER=s3.');
        }

        this.bucket = bucket;

        const clientConfig = { region };
        // Local dev me .env keys use hongi; EC2 par empty hone par IAM Role automatic use hoga
        if (accessKeyId && secretAccessKey) {
            clientConfig.credentials = { accessKeyId, secretAccessKey };
        }

        this.client = new S3Client(clientConfig);
    }

    getUploadDirectory() {
        throw new Error('S3StorageProvider does not use a local upload directory.');
    }

    generateStorageKey(extension = '') {
        const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase();
        const id = crypto.randomUUID();
        return cleanExt ? `uploads/${id}.${cleanExt}` : `uploads/${id}`;
    }

    async resolveDownloadPath(_storageKey) {
        throw new Error('S3StorageProvider does not resolve local filesystem paths.');
    }

    async uploadFile({ storageKey, buffer, mimeType }) {
        await this.client.send(
            new PutObjectCommand({
                Bucket: this.bucket,
                Key: storageKey,
                Body: buffer,
                ContentType: mimeType,
            })
        );
        return storageKey;
    }

    async fileExists(storageKey) {
        try {
            await this.client.send(
                new HeadObjectCommand({
                    Bucket: this.bucket,
                    Key: storageKey,
                })
            );
            return true;
        } catch (error) {
            if (error?.$metadata?.httpStatusCode === 404 || error?.name === 'NotFound') {
                return false;
            }
            throw error;
        }
    }

    async createReadStream(storageKey) {
        const response = await this.client.send(
            new GetObjectCommand({
                Bucket: this.bucket,
                Key: storageKey,
            })
        );
        return response.Body;
    }

    async deleteFile(storageKey) {
        await this.client.send(
            new DeleteObjectCommand({
                Bucket: this.bucket,
                Key: storageKey,
            })
        );
        return true;
    }
}
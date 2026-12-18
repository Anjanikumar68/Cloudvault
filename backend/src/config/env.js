import 'dotenv/config';

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI?.trim() || '',
  jwtSecret: process.env.JWT_SECRET?.trim() || '',
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB) || 10,
  storageProvider: process.env.STORAGE_PROVIDER?.trim().toLowerCase() || 'local',
  trashRetentionDays: Number(process.env.TRASH_RETENTION_DAYS) || 30,

  awsRegion: process.env.AWS_REGION?.trim() || '',
  awsS3Bucket: process.env.AWS_S3_BUCKET?.trim() || '',
  awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim() || '',
  awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim() || '',
};

export default env;

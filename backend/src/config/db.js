import mongoose from 'mongoose';
import env from './env.js';

/**
 * Connect to MongoDB Atlas using MONGODB_URI from environment configuration.
 * Skips connection with a warning if MONGODB_URI is not configured yet.
 */
export async function connectDB() {
  if (!env.mongodbUri) {
    console.warn('[MongoDB] MONGODB_URI is not set. Skipping database connection.');
    return null;
  }

  try {
    const connection = await mongoose.connect(env.mongodbUri);
    console.log(`[MongoDB] Connected: ${connection.connection.host}`);
    return connection;
  } catch (error) {
    console.error(`[MongoDB] Connection failed: ${error.message}`);
    throw error;
  }
}

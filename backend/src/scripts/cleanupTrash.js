import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { cleanupExpiredTrash } from '../services/trashCleanup.service.js';

async function runCleanup() {
  try {
    const connection = await connectDB();
    if (!connection) {
      console.error('[Trash Cleanup] MONGODB_URI is required to run retention cleanup.');
      process.exitCode = 1;
      return;
    }

    const summary = await cleanupExpiredTrash();
    console.log('[Trash Cleanup] Completed:', JSON.stringify(summary));
  } catch (error) {
    console.error('[Trash Cleanup] Failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

runCleanup();

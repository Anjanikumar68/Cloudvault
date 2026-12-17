import app from './app.js';
import { validateAuthConfig } from './config/auth.js';
import { connectDB } from './config/db.js';
import env from './config/env.js';

async function startServer() {
  try {
    validateAuthConfig();
    await connectDB();

    const server = app.listen(env.port, () => {
      console.log(`[CloudVault API] Server running on http://localhost:${env.port} (${env.nodeEnv})`);
    });

    const shutdown = (signal) => {
      console.log(`[CloudVault API] ${signal} received. Shutting down gracefully...`);
      server.close(() => {
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('[CloudVault API] Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();

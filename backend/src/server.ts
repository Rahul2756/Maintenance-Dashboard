import { createApp } from './app';
import mongoose from 'mongoose';
import { config } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/db';
import { ensureDefaultSeedData } from './utils/seedData';

async function bootstrap(): Promise<void> {
  const app = createApp();

  // Attempt database connection
  await connectDatabase();

  // Ensure approved activities and default project exist if connected
  if (mongoose.connection.readyState === 1) {
    try {
      const seedResult = await ensureDefaultSeedData();
      console.log(`[Database] Approved activities verified (${seedResult.activitiesCount} active). Default project ready.`);
    } catch (seedErr) {
      console.warn('[Database] Seed data check warning:', seedErr);
    }
  } else {
    console.warn('[Database] Running in offline / dev fallback mode (MongoDB not connected).');
  }

  const server = app.listen(config.port, () => {
    console.log('====================================================');
    console.log('🚀 NH-334 Maintenance Dashboard Backend API Started');
    console.log(`📡 Server running on: http://localhost:${config.port}`);
    console.log(`🌐 Health check:      http://localhost:${config.port}/api/health`);
    console.log(`🗄️  Database status:  http://localhost:${config.port}/api/db-status`);
    console.log(`⚙️  Environment:      ${config.nodeEnv}`);
    console.log('====================================================');
  });

  // Graceful shutdown handlers
  const gracefulShutdown = async (signal: string) => {
    console.log(`\n[Process] Received ${signal}. Initiating graceful shutdown...`);

    server.close(async () => {
      console.log('[Server] HTTP listener closed.');
      await disconnectDatabase();
      console.log('[Process] Graceful shutdown completed. Exiting.');
      process.exit(0);
    });

    // Force exit if shutdown hangs over 10 seconds
    setTimeout(() => {
      console.error('[Process] Forced shutdown due to timeout.');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

bootstrap().catch(err => {
  console.error('[Fatal] Failed to bootstrap backend server:', err);
  process.exit(1);
});

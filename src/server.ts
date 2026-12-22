import http from 'http';
import { createApp } from './app';
import { closeDB, connectDB } from './config/database';
import { env } from './config/env';
import { initSocketServer } from './socket';

async function bootstrap(): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  try {
    await connectDB();
    console.log('Connected to MongoDB');
  } catch (error) {
    console.warn('MongoDB connection skipped or failed at startup:', error instanceof Error ? error.message : error);
  }

  server.listen(env.PORT, () => {
    console.log(`MediSlot backend running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async () => {
    console.log('Shutting down server...');
    await closeDB();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();

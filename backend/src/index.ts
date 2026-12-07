import 'dotenv/config';
import { buildApp } from './app.ts';
import { errorForLog } from './common/errors.ts';

const PORT = Number(process.env.PORT) || 5001;

/**
 * Builds the API and listens on every interface so the container port mapping can reach it.
 * @example node dist/src/index.js // Server running on http://localhost:5001
 */
async function start(): Promise<void> {
  const app = buildApp();
  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`Server running on http://localhost:${PORT}`);
}

// Fatal runtime failures terminate the process so the process manager can restart it.
if (process.env.NODE_ENV !== 'test') {
  process.on('uncaughtException', (error: Error) => {
    console.error('[uncaughtException] Error terminating process', errorForLog(error));
    process.exit(1);
  });

  process.on('unhandledRejection', (error: Error) => {
    console.error('[unhandledRejection] Error terminating process', errorForLog(error));
    process.exit(1);
  });
}

start().catch((error: Error) => {
  console.error('[startup] Error starting server', errorForLog(error));
  process.exit(1);
});

import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startScheduler } from './jobs/scheduler.js';
import { seedAdmin } from './seed.js';

async function main(): Promise<void> {
  await connectDatabase();
  await seedAdmin();

  const app = createApp();
  app.listen(env.PORT, () => {
    logger.info(`API server listening on http://localhost:${env.PORT}`);
  });

  startScheduler();
}

main().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});

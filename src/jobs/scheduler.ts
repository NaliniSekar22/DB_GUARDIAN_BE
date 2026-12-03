import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { CloudAccount } from '../models/CloudAccount.js';
import { runScan } from '../services/inventory.service.js';

export function startScheduler(): cron.ScheduledTask {
  const task = cron.schedule(env.SCAN_CRON, async () => {
    logger.info('Scheduled inventory scan started');
    const accounts = await CloudAccount.find({ isActive: true }).lean();

    for (const account of accounts) {
      try {
        await runScan(String(account._id), 'scheduler');
      } catch (err) {
        logger.error({ err, account: account.name }, 'Scheduled scan failed');
      }
    }
  });

  logger.info({ cron: env.SCAN_CRON }, 'Scheduler started');
  return task;
}

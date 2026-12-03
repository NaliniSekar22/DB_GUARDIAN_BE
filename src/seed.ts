import { User } from './models/User.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { logger } from './config/logger.js';

export async function seedAdmin(): Promise<void> {
  const existing = await User.findOne({ email: env.SEED_ADMIN_EMAIL });
  if (existing) return;

  await User.create({
    name: 'Administrator',
    email: env.SEED_ADMIN_EMAIL,
    passwordHash: env.SEED_ADMIN_PASSWORD,
    role: 'admin',
  });
  logger.info({ email: env.SEED_ADMIN_EMAIL }, 'Seeded default admin user');
}

const isDirectRun =
  process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');

if (isDirectRun) {
  connectDatabase()
    .then(seedAdmin)
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, 'Seeding failed');
      process.exit(1);
    });
}

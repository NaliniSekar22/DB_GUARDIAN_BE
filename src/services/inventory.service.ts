import { Alert } from '../models/Alert.js';
import { CloudAccount } from '../models/CloudAccount.js';
import { DatabaseInstance } from '../models/DatabaseInstance.js';
import { ScanJob } from '../models/ScanJob.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../config/logger.js';
import { getProvider } from './discovery/index.js';
import { computeUnusedScore, refreshRecommendations } from './recommendation.service.js';
import { alertService } from './alert.service.js';
import { computeSnapshot } from './cost.service.js';

export interface ScanResult {
  discoveredCount: number;
  newUnused: number;
}

export async function runScan(
  accountId: string,
  triggeredBy: 'manual' | 'scheduler' = 'manual',
): Promise<ScanResult> {
  const account = await CloudAccount.findById(accountId);
  if (!account) throw ApiError.notFound('Cloud account not found');
  if (!account.isActive) throw ApiError.badRequest('Account is inactive');

  const provider = getProvider(account.provider);
  const job = await ScanJob.create({
    accountId,
    provider: account.provider,
    triggeredBy,
    status: 'RUNNING',
  });

  try {
    const discovered = await provider.discover(account);
    let newUnused = 0;

    for (const d of discovered) {
      const assessment = computeUnusedScore({
        avgConnections: d.metrics.avgConnections,
        cpuUtilization: d.metrics.cpuUtilization,
        queryRate: d.metrics.queryRate,
        lastAccessAt: d.metrics.lastAccessAt,
      });

      const existing = await DatabaseInstance.findOne({
        accountId,
        externalId: d.externalId,
      });

      const update = {
        name: d.name,
        provider: d.provider,
        engine: d.engine,
        region: d.region,
        instanceClass: d.instanceClass,
        vcpus: d.vcpus,
        memoryGb: d.memoryGb,
        storageGb: d.storageGb,
        status: d.status,
        endpoint: d.endpoint,
        tags: d.tags,
        metrics: d.metrics,
        costPerHour: d.cost.costPerHour,
        costPerMonth: d.cost.costPerMonth,
        currency: d.cost.currency,
        unusedScore: assessment.unusedScore,
        isUnused: assessment.isUnused,
        unusedReasons: assessment.unusedReasons,
        lastScanAt: new Date(),
      };

      await DatabaseInstance.findOneAndUpdate(
        { accountId, externalId: d.externalId },
        {
          $set: update,
          $setOnInsert: {
            accountId,
            externalId: d.externalId,
            firstSeenAt: new Date(),
          },
        },
        { upsert: true },
      );

      if (assessment.isUnused && !existing?.isUnused) newUnused++;
    }

    job.discoveredCount = discovered.length;
    job.status = 'SUCCESS';
    job.finishedAt = new Date();
    await job.save();

    account.lastScanAt = new Date();
    account.lastScanStatus = 'success';
    account.lastScanError = null;
    await account.save();

    await refreshRecommendations(accountId);
    await createUnusedAlerts(accountId);
    await computeSnapshot();

    logger.info(
      { accountId, provider: account.provider, discovered: discovered.length },
      'Scan completed',
    );

    return { discoveredCount: discovered.length, newUnused };
  } catch (err) {
    const message = (err as Error).message;
    job.status = 'FAILED';
    job.error = message;
    job.finishedAt = new Date();
    await job.save();

    account.lastScanAt = new Date();
    account.lastScanStatus = 'failed';
    account.lastScanError = message;
    await account.save();

    await alertService.create({
      type: 'SCAN_FAILED',
      severity: 'CRITICAL',
      message: `Inventory scan failed for account "${account.name}"`,
      accountId,
      metadata: { error: message },
    });

    throw err;
  }
}

async function createUnusedAlerts(accountId: string): Promise<void> {
  const unused = await DatabaseInstance.find({ accountId, isUnused: true }).lean();

  for (const inst of unused) {
    const alreadyAlerted = await Alert_existsForInstance(inst._id);
    if (alreadyAlerted) continue;

    await alertService.create({
      type: 'UNUSED_DB_DETECTED',
      severity: 'WARNING',
      message: `"${inst.name}" appears unused (score ${inst.unusedScore}/100)`,
      instanceId: String(inst._id),
      accountId,
      metadata: { unusedScore: inst.unusedScore, costPerMonth: inst.costPerMonth },
    });
  }
}

async function Alert_existsForInstance(instanceId: unknown): Promise<boolean> {
  const count = await Alert.countDocuments({
    instanceId,
    type: 'UNUSED_DB_DETECTED',
  });
  return count > 0;
}

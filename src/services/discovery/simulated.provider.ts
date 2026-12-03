import type { CloudAccountDoc } from '../../models/CloudAccount.js';
import { estimateCost } from '../pricing.js';
import type {
  CloudProvider,
  ConnectionTestResult,
  DiscoveredDatabase,
} from './provider.interface.js';

interface SeedSpec {
  name: string;
  engine: string;
  region: string;
  instanceClass: string;
  vcpus: number;
  memoryGb: number;
  storageGb: number;
  avgConnections: number;
  maxConnections: number;
  cpuUtilization: number;
  queryRate: number;
  lastAccessDaysAgo: number;
  status: string;
  tags?: Record<string, string>;
}

// Deterministic sample inventory. Useful for demos, tests and CI where no
// real cloud credentials are available.
const SEED_DATA: SeedSpec[] = [
  { name: 'prod-orders-db', engine: 'postgres', region: 'us-east-1', instanceClass: 'db.r6g.xlarge', vcpus: 4, memoryGb: 32, storageGb: 500, avgConnections: 320, maxConnections: 800, cpuUtilization: 38, queryRate: 1450, lastAccessDaysAgo: 0, status: 'available', tags: { env: 'prod' } },
  { name: 'prod-users-db', engine: 'mysql', region: 'us-east-1', instanceClass: 'db.r6g.large', vcpus: 2, memoryGb: 16, storageGb: 250, avgConnections: 180, maxConnections: 500, cpuUtilization: 29, queryRate: 900, lastAccessDaysAgo: 0, status: 'available', tags: { env: 'prod' } },
  { name: 'prod-catalog-mongo', engine: 'mongodb', region: 'us-east-1', instanceClass: 'db.r6g.2xlarge', vcpus: 8, memoryGb: 64, storageGb: 1000, avgConnections: 540, maxConnections: 1200, cpuUtilization: 45, queryRate: 3200, lastAccessDaysAgo: 0, status: 'available', tags: { env: 'prod' } },
  { name: 'staging-checkout-db', engine: 'postgres', region: 'us-west-2', instanceClass: 'db.t3.large', vcpus: 2, memoryGb: 8, storageGb: 100, avgConnections: 4, maxConnections: 200, cpuUtilization: 2, queryRate: 12, lastAccessDaysAgo: 4, status: 'available', tags: { env: 'staging' } },
  { name: 'legacy-crm-db', engine: 'sqlserver', region: 'us-east-1', instanceClass: 'db.m5.4xlarge', vcpus: 16, memoryGb: 64, storageGb: 2000, avgConnections: 0, maxConnections: 1500, cpuUtilization: 1, queryRate: 0, lastAccessDaysAgo: 120, status: 'available', tags: { env: 'legacy' } },
  { name: 'dev-analytics-db', engine: 'postgres', region: 'eu-west-1', instanceClass: 'db.t3.medium', vcpus: 2, memoryGb: 4, storageGb: 80, avgConnections: 1, maxConnections: 100, cpuUtilization: 3, queryRate: 5, lastAccessDaysAgo: 38, status: 'available', tags: { env: 'dev' } },
  { name: 'qa-regression-db', engine: 'mysql', region: 'eu-west-1', instanceClass: 'db.t3.small', vcpus: 2, memoryGb: 2, storageGb: 40, avgConnections: 0, maxConnections: 60, cpuUtilization: 1, queryRate: 0, lastAccessDaysAgo: 74, status: 'available', tags: { env: 'qa' } },
  { name: 'prod-cache', engine: 'redis', region: 'us-east-1', instanceClass: 'cache.m6g.large', vcpus: 2, memoryGb: 12, storageGb: 0, avgConnections: 950, maxConnections: 2000, cpuUtilization: 22, queryRate: 4800, lastAccessDaysAgo: 0, status: 'available', tags: { env: 'prod' } },
  { name: 'sandbox-mongo', engine: 'mongodb', region: 'ap-south-1', instanceClass: 'db.t3.small', vcpus: 2, memoryGb: 2, storageGb: 20, avgConnections: 0, maxConnections: 40, cpuUtilization: 1, queryRate: 0, lastAccessDaysAgo: 55, status: 'available', tags: { env: 'sandbox' } },
  { name: 'prod-reporting-warehouse', engine: 'postgres', region: 'us-east-1', instanceClass: 'db.r6g.4xlarge', vcpus: 16, memoryGb: 128, storageGb: 4000, avgConnections: 210, maxConnections: 1000, cpuUtilization: 52, queryRate: 2600, lastAccessDaysAgo: 0, status: 'available', tags: { env: 'prod' } },
  { name: 'uat-legacy-mysql', engine: 'mysql', region: 'us-west-2', instanceClass: 'db.m5.xlarge', vcpus: 4, memoryGb: 16, storageGb: 300, avgConnections: 2, maxConnections: 300, cpuUtilization: 4, queryRate: 8, lastAccessDaysAgo: 90, status: 'available', tags: { env: 'uat' } },
  { name: 'prod-inventory-db', engine: 'postgres', region: 'eu-central-1', instanceClass: 'db.r6g.xlarge', vcpus: 4, memoryGb: 32, storageGb: 600, avgConnections: 260, maxConnections: 700, cpuUtilization: 31, queryRate: 1100, lastAccessDaysAgo: 0, status: 'available', tags: { env: 'prod' } },
];

export class SimulatedProvider implements CloudProvider {
  readonly name = 'simulated';
  readonly available = true;

  async discover(account: CloudAccountDoc): Promise<DiscoveredDatabase[]> {
    const list = SEED_DATA.filter((s) =>
      account.regions && account.regions.length > 0
        ? account.regions.includes(s.region)
        : true,
    );

    return list.map((s, i) => {
      const cost = estimateCost(s.engine, s.vcpus, s.memoryGb, s.storageGb);
      return {
        externalId: `sim-${account._id}-${i}-${s.name}`,
        name: s.name,
        provider: 'simulated',
        engine: s.engine,
        region: s.region,
        instanceClass: s.instanceClass,
        vcpus: s.vcpus,
        memoryGb: s.memoryGb,
        storageGb: s.storageGb,
        status: s.status,
        endpoint: `${s.name}.${s.region}.simulated.internal`,
        tags: s.tags,
        metrics: {
          avgConnections: s.avgConnections,
          maxConnections: s.maxConnections,
          cpuUtilization: s.cpuUtilization,
          queryRate: s.queryRate,
          lastAccessAt:
            s.lastAccessDaysAgo > 0
              ? new Date(Date.now() - s.lastAccessDaysAgo * 24 * 60 * 60 * 1000)
              : new Date(),
          uptimeDays: Math.max(30, 365 - s.lastAccessDaysAgo),
        },
        cost,
      };
    });
  }

  async testConnection(_account: CloudAccountDoc): Promise<ConnectionTestResult> {
    return { ok: true, message: 'Simulated provider is always available' };
  }
}

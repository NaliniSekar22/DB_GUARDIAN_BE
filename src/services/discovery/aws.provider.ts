import type { CloudAccountDoc } from '../../models/CloudAccount.js';
import { env } from '../../config/env.js';
import { estimateCost } from '../pricing.js';
import { normalizeEngine, parseInstanceClass } from './util.js';
import type {
  CloudProvider,
  ConnectionTestResult,
  DiscoveredDatabase,
} from './provider.interface.js';

const SDK_PACKAGE = '@aws-sdk/client-rds';

export class AwsProvider implements CloudProvider {
  readonly name = 'aws';

  get available(): boolean {
    return Boolean(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY);
  }
  get unavailableReason(): string | undefined {
    return this.available ? undefined : 'AWS credentials not configured (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY)';
  }

  private credentials(account: CloudAccountDoc) {
    const creds = (account.credentials ?? {}) as Record<string, string>;
    return {
      accessKeyId: creds.accessKeyId ?? env.AWS_ACCESS_KEY_ID,
      secretAccessKey: creds.secretAccessKey ?? env.AWS_SECRET_ACCESS_KEY,
    };
  }

  async discover(account: CloudAccountDoc): Promise<DiscoveredDatabase[]> {
    const { RDSClient, DescribeDBInstancesCommand } = await this.loadSdk();
    const creds = this.credentials(account);
    if (!creds.accessKeyId || !creds.secretAccessKey) {
      throw new Error('AWS credentials not configured');
    }

    const regions = account.regions?.length ? account.regions : [env.AWS_REGION];
    const found: DiscoveredDatabase[] = [];

    for (const region of regions) {
      const client = new RDSClient({ region, credentials: creds });
      const res = await client.send(new DescribeDBInstancesCommand({}));
      for (const inst of res.DBInstances ?? []) {
        const engine = normalizeEngine(inst.Engine);
        const { vcpus, memoryGb } = parseInstanceClass(inst.DBInstanceClass);
        const storageGb = Number(inst.AllocatedStorage ?? 0);
        found.push({
          externalId: inst.DBInstanceIdentifier,
          name: inst.DBInstanceIdentifier,
          provider: 'aws',
          engine,
          region,
          instanceClass: inst.DBInstanceClass,
          vcpus,
          memoryGb,
          storageGb,
          status: inst.DBInstanceStatus,
          endpoint: inst.Endpoint?.Address,
          tags: this.tagMap(inst.TagList),
          metrics: {
            avgConnections: 0,
            maxConnections: 0,
            cpuUtilization: 0,
            queryRate: 0,
            lastAccessAt: null,
            uptimeDays: this.daysSince(inst.InstanceCreateTime),
          },
          cost: estimateCost(engine, vcpus, memoryGb, storageGb),
        });
      }
    }
    return found;
  }

  async testConnection(account: CloudAccountDoc): Promise<ConnectionTestResult> {
    try {
      const { RDSClient, DescribeDBInstancesCommand } = await this.loadSdk();
      const creds = this.credentials(account);
      if (!creds.accessKeyId || !creds.secretAccessKey) {
        return { ok: false, message: 'AWS credentials not configured' };
      }
      const client = new RDSClient({ region: env.AWS_REGION, credentials: creds });
      await client.send(new DescribeDBInstancesCommand({ MaxRecords: 1 }));
      return { ok: true, message: 'AWS credentials are valid' };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
  }

  private async loadSdk(): Promise<any> {
    try {
      return await import(SDK_PACKAGE);
    } catch {
      throw new Error(
        `AWS SDK is not installed. Run: npm install ${SDK_PACKAGE}`,
      );
    }
  }

  private tagMap(tags?: { Key?: string; Value?: string }[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const t of tags ?? []) if (t.Key) out[t.Key] = t.Value ?? '';
    return out;
  }

  private daysSince(date?: Date | string): number {
    if (!date) return 0;
    const diff = Date.now() - new Date(date).getTime();
    return Math.max(0, Math.round(diff / 86400000));
  }
}

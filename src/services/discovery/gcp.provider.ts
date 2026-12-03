import type { CloudAccountDoc } from '../../models/CloudAccount.js';
import { env } from '../../config/env.js';
import { estimateCost } from '../pricing.js';
import { normalizeEngine, parseInstanceClass } from './util.js';
import type {
  CloudProvider,
  ConnectionTestResult,
  DiscoveredDatabase,
} from './provider.interface.js';

const GOOGLEAPIS_PACKAGE = 'googleapis';

export class GcpProvider implements CloudProvider {
  readonly name = 'gcp';

  get available(): boolean {
    return Boolean(env.GCP_PROJECT_ID);
  }
  get unavailableReason(): string | undefined {
    return this.available
      ? undefined
      : 'GCP project not configured (GCP_PROJECT_ID)';
  }

  private async client(account: CloudAccountDoc) {
    const creds = (account.credentials ?? {}) as Record<string, string>;
    const projectId = creds.projectId ?? env.GCP_PROJECT_ID;
    if (!projectId) throw new Error('GCP project ID not configured');

    const { google } = await this.loadSdk();
    const auth = new google.auth.GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });
    return {
      sqladmin: google.sqladmin({ version: 'v1beta4', auth }),
      projectId,
    };
  }

  async discover(account: CloudAccountDoc): Promise<DiscoveredDatabase[]> {
    const { sqladmin, projectId } = await this.client(account);
    const res = await sqladmin.instances.list({ project: projectId });
    const found: DiscoveredDatabase[] = [];

    for (const inst of res.data.items ?? []) {
      const engine = normalizeEngine(inst.databaseVersion ?? 'cloudsql');
      const { vcpus, memoryGb } = parseInstanceClass(inst.settings?.tier ?? '');
      const storageGb = Number(inst.settings?.dataDiskSizeGb ?? 0);

      found.push({
        externalId: inst.name ?? 'unknown',
        name: inst.name ?? 'unknown',
        provider: 'gcp',
        engine,
        region: inst.region ?? '',
        instanceClass: inst.settings?.tier ?? '',
        vcpus,
        memoryGb,
        storageGb,
        status: inst.state ?? 'unknown',
        endpoint: inst.ipAddresses?.[0]?.ipAddress,
        tags: {},
        metrics: {
          avgConnections: 0,
          maxConnections: 0,
          cpuUtilization: 0,
          queryRate: 0,
          lastAccessAt: null,
          uptimeDays: 0,
        },
        cost: estimateCost(engine, vcpus, memoryGb, storageGb),
      });
    }
    return found;
  }

  async testConnection(account: CloudAccountDoc): Promise<ConnectionTestResult> {
    try {
      const { sqladmin, projectId } = await this.client(account);
      await sqladmin.instances.list({ project: projectId, maxResults: 1 });
      return { ok: true, message: 'GCP credentials are valid' };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
  }

  private async loadSdk(): Promise<any> {
    try {
      return await import(GOOGLEAPIS_PACKAGE);
    } catch {
      throw new Error(`GCP SDK is not installed. Run: npm install ${GOOGLEAPIS_PACKAGE}`);
    }
  }
}

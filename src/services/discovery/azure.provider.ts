import type { CloudAccountDoc } from '../../models/CloudAccount.js';
import { env } from '../../config/env.js';
import { estimateCost } from '../pricing.js';
import { normalizeEngine, parseInstanceClass } from './util.js';
import type {
  CloudProvider,
  ConnectionTestResult,
  DiscoveredDatabase,
} from './provider.interface.js';

const IDENTITY_PACKAGE = '@azure/identity';
const RESOURCES_PACKAGE = '@azure/arm-resources';

// Azure resource types that map to managed database offerings.
const DB_RESOURCE_TYPES = [
  'Microsoft.Sql/servers/databases',
  'Microsoft.DBforPostgreSQL/flexibleServers',
  'Microsoft.DBforMySQL/flexibleServers',
  'Microsoft.DocumentDB/databaseAccounts',
];

export class AzureProvider implements CloudProvider {
  readonly name = 'azure';

  get available(): boolean {
    return Boolean(
      env.AZURE_TENANT_ID && env.AZURE_CLIENT_ID && env.AZURE_SUBSCRIPTION_ID,
    );
  }
  get unavailableReason(): string | undefined {
    return this.available
      ? undefined
      : 'Azure credentials not configured (AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_SUBSCRIPTION_ID)';
  }

  private async clients(account: CloudAccountDoc) {
    const creds = (account.credentials ?? {}) as Record<string, string>;
    const tenantId = creds.tenantId ?? env.AZURE_TENANT_ID;
    const clientId = creds.clientId ?? env.AZURE_CLIENT_ID;
    const clientSecret = creds.clientSecret ?? env.AZURE_CLIENT_SECRET;
    const subscriptionId = creds.subscriptionId ?? env.AZURE_SUBSCRIPTION_ID;

    if (!tenantId || !clientId || !subscriptionId) {
      throw new Error('Azure credentials not configured');
    }

    const identity = await this.importOrThrow(IDENTITY_PACKAGE, 'npm install @azure/identity');
    const resources = await this.importOrThrow(
      RESOURCES_PACKAGE,
      'npm install @azure/arm-resources',
    );

    const credential = clientSecret
      ? new identity.ClientSecretCredential(tenantId, clientId, clientSecret)
      : new identity.DefaultAzureCredential();

    return { resources, credential, subscriptionId };
  }

  async discover(account: CloudAccountDoc): Promise<DiscoveredDatabase[]> {
    const { resources, credential, subscriptionId } = await this.clients(account);
    const client = new resources.ResourceManagementClient(credential, subscriptionId);

    const found: DiscoveredDatabase[] = [];
    for await (const resource of client.resources.list()) {
      if (!resource.type || !DB_RESOURCE_TYPES.includes(resource.type)) continue;

      const engine = this.engineFromType(resource.type);
      const sku = (resource.sku?.name ?? '') as string;
      const { vcpus, memoryGb } = parseInstanceClass(sku);
      const storageGb = 0; // Azure storage is metered separately; refine per-resource.

      found.push({
        externalId: resource.id ?? resource.name ?? 'unknown',
        name: resource.name ?? 'unknown',
        provider: 'azure',
        engine,
        region: resource.location ?? '',
        instanceClass: sku || resource.type,
        vcpus,
        memoryGb,
        storageGb,
        status: resource.provisioningState ?? 'unknown',
        tags: resource.tags ?? {},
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
      await this.clients(account);
      return { ok: true, message: 'Azure credentials are valid' };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
  }

  private engineFromType(type: string): string {
    if (type.startsWith('Microsoft.DocumentDB')) return 'cosmosdb';
    if (type.startsWith('Microsoft.DBforPostgreSQL')) return 'postgres';
    if (type.startsWith('Microsoft.DBforMySQL')) return 'mysql';
    if (type.startsWith('Microsoft.Sql')) return 'sqlserver';
    return normalizeEngine(type.split('/').pop() ?? type);
  }

  private async importOrThrow(pkg: string, hint: string): Promise<any> {
    try {
      return await import(pkg);
    } catch {
      throw new Error(`Azure SDK is not installed. Run: ${hint}`);
    }
  }
}

import { MongoClient } from 'mongodb';
import type { CloudAccountDoc } from '../../models/CloudAccount.js';
import { estimateCost } from '../pricing.js';
import type {
  CloudProvider,
  ConnectionTestResult,
  DiscoveredDatabase,
  DbMetrics,
} from './provider.interface.js';

const CONNECT_TIMEOUT_MS = 10_000;

function getConnectionStrings(account: CloudAccountDoc): string[] {
  const creds = (account.credentials ?? {}) as Record<string, unknown>;
  const list = creds.connectionStrings ?? creds.connectionString;
  if (Array.isArray(list)) return list.filter((c) => typeof c === 'string') as string[];
  if (typeof list === 'string') return [list];
  return [];
}

export class MongoDbProvider implements CloudProvider {
  readonly name = 'mongodb';
  readonly available = true;

  async discover(account: CloudAccountDoc): Promise<DiscoveredDatabase[]> {
    const connectionStrings = getConnectionStrings(account);
    if (connectionStrings.length === 0) {
      throw new Error('No MongoDB connection string configured for this account');
    }

    const results: DiscoveredDatabase[] = [];
    for (const uri of connectionStrings) {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
      });
      try {
        await client.connect();
        results.push(await this.inspect(client, uri, account));
      } finally {
        await client.close().catch(() => undefined);
      }
    }
    return results;
  }

  private async inspect(
    client: MongoClient,
    uri: string,
    account: CloudAccountDoc,
  ): Promise<DiscoveredDatabase> {
    const admin = client.db('admin');
    const serverStatus = (await admin.command({ serverStatus: 1 })) as Record<string, unknown>;
    const hostInfo = (await admin.command({ hostInfo: 1 })) as Record<string, unknown>;

    const connections = (serverStatus.connections ?? {}) as Record<string, unknown>;
    const avgConnections = Number(connections.current ?? 0);
    const maxConnections = Number(connections.available ?? 0) + avgConnections;

    const opcounters = (serverStatus.opcounters ?? {}) as Record<string, unknown>;
    const queryRate = Number(opcounters.query ?? 0);

    const system = (hostInfo.system ?? {}) as Record<string, unknown>;
    const memGb = Math.round((Number(system.memSizeMB ?? 0) / 1024) * 100) / 100 || 2;
    const vcpus = Number((system.numCores as number | undefined) ?? 2);

    // Aggregate storage across user databases.
    const dbs = await admin.admin().listDatabases();
    let storageBytes = 0;
    for (const db of dbs.databases) {
      const stats = await client.db(db.name).stats().catch(() => null);
      if (stats) storageBytes += stats.dataSize ?? 0;
    }
    const storageGb = Math.round((storageBytes / 1024 ** 3) * 100) / 100;

    const name = new URL(uri).pathname.replace(/^\//, '') || 'mongodb-instance';
    const cost = estimateCost('mongodb', vcpus, memGb, storageGb);

    return {
      externalId: `mongo-${Buffer.from(uri).toString('base64').slice(0, 24)}`,
      name,
      provider: 'mongodb',
      engine: 'mongodb',
      region: 'on-premises',
      instanceClass: `${vcpus} vCPU / ${memGb} GB`,
      vcpus,
      memoryGb: memGb,
      storageGb,
      status: 'available',
      endpoint: uri.replace(/\/\/.*@/, '//***@'),
      metrics: this.buildMetrics(serverStatus, avgConnections, maxConnections, queryRate),
      cost,
    };
  }

  private buildMetrics(
    serverStatus: Record<string, unknown>,
    avgConnections: number,
    maxConnections: number,
    queryRate: number,
  ): DbMetrics {
    const globalLock = (serverStatus.globalLock ?? {}) as Record<string, unknown>;
    const activeClients = Number(
      ((globalLock.activeClients ?? {}) as Record<string, unknown>).total ?? 0,
    );
    const uptimeSeconds = Number(serverStatus.uptime ?? 0);

    // Rough CPU proxy derived from active clients vs available cores.
    const cpuUtilization = Math.min(100, Math.round(activeClients * 2));

    return {
      avgConnections,
      maxConnections,
      cpuUtilization,
      queryRate,
      lastAccessAt: new Date(),
      uptimeDays: Math.round(uptimeSeconds / 86400),
    };
  }

  async testConnection(account: CloudAccountDoc): Promise<ConnectionTestResult> {
    const connectionStrings = getConnectionStrings(account);
    if (connectionStrings.length === 0) {
      return { ok: false, message: 'No MongoDB connection string configured' };
    }
    const client = new MongoClient(connectionStrings[0], {
      serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
    });
    try {
      await client.connect();
      await client.db('admin').command({ ping: 1 });
      return { ok: true, message: 'Connected successfully' };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    } finally {
      await client.close().catch(() => undefined);
    }
  }
}

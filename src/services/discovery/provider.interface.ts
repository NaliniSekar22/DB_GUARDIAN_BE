import type { CloudAccountDoc } from '../../models/CloudAccount.js';

export interface DbMetrics {
  avgConnections: number;
  maxConnections: number;
  cpuUtilization: number; // percent 0-100
  queryRate: number; // queries/second
  lastAccessAt?: Date | null;
  uptimeDays: number;
}

export interface DbCost {
  costPerHour: number;
  costPerMonth: number;
  currency: string;
}

export interface DiscoveredDatabase {
  externalId: string;
  name: string;
  provider: string;
  engine: string;
  region: string;
  instanceClass: string;
  vcpus: number;
  memoryGb: number;
  storageGb: number;
  status: string;
  endpoint?: string;
  tags?: Record<string, string>;
  metrics: DbMetrics;
  cost: DbCost;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
}

export interface CloudProvider {
  readonly name: string;
  /** Whether this provider can run (dependencies/credentials present). */
  readonly available: boolean;
  readonly unavailableReason?: string;
  discover(account: CloudAccountDoc): Promise<DiscoveredDatabase[]>;
  testConnection(account: CloudAccountDoc): Promise<ConnectionTestResult>;
}

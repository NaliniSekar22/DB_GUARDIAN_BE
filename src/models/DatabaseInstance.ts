import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const ENGINES = [
  'postgres',
  'mysql',
  'mongodb',
  'sqlserver',
  'mariadb',
  'redis',
  'oracle',
  'dynamodb',
  'cosmosdb',
  'cloudsql',
] as const;

const databaseInstanceSchema = new Schema(
  {
    externalId: { type: String, required: true },
    name: { type: String, required: true },
    provider: { type: String, required: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'CloudAccount', required: true },
    engine: { type: String, enum: ENGINES, required: true },
    region: { type: String, default: '' },
    instanceClass: { type: String, default: '' },
    vcpus: { type: Number, default: 0 },
    memoryGb: { type: Number, default: 0 },
    storageGb: { type: Number, default: 0 },
    status: { type: String, default: 'unknown' },
    endpoint: { type: String, default: '' },
    tags: { type: Schema.Types.Mixed, default: {} },

    // Usage metrics from the latest scan
    metrics: {
      avgConnections: { type: Number, default: 0 },
      maxConnections: { type: Number, default: 0 },
      cpuUtilization: { type: Number, default: 0 },
      queryRate: { type: Number, default: 0 },
      lastAccessAt: { type: Date, default: null },
      uptimeDays: { type: Number, default: 0 },
    },

    // Cost analysis
    costPerHour: { type: Number, default: 0 },
    costPerMonth: { type: Number, default: 0 },
    currency: { type: String, default: 'USD' },

    // Unused detection
    unusedScore: { type: Number, default: 0 }, // 0-100, higher = more idle
    isUnused: { type: Boolean, default: false },
    unusedReasons: { type: [String], default: [] },

    firstSeenAt: { type: Date, default: Date.now },
    lastScanAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

databaseInstanceSchema.index({ accountId: 1, externalId: 1 }, { unique: true });
databaseInstanceSchema.index({ isUnused: 1 });
databaseInstanceSchema.index({ provider: 1 });
databaseInstanceSchema.index({ costPerMonth: -1 });

export type DatabaseInstanceDoc = HydratedDocument<InferSchemaType<typeof databaseInstanceSchema>>;

export const DatabaseInstance = model('DatabaseInstance', databaseInstanceSchema);

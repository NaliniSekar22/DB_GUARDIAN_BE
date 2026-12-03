import { CostSnapshot } from '../models/CostSnapshot.js';
import { DatabaseInstance } from '../models/DatabaseInstance.js';
import { pendingSavingsTotal } from './recommendation.service.js';

function startOfDay(date = new Date()): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function computeSnapshot(): Promise<void> {
  const instances = await DatabaseInstance.find({}).lean();

  const totalCostPerMonth = round2(
    instances.reduce((sum, i) => sum + (i.costPerMonth ?? 0), 0),
  );
  const unusedInstances = instances.filter((i) => i.isUnused).length;
  const potentialSavingsPerMonth = round2(await pendingSavingsTotal());

  const byProvider = aggregate(instances, 'provider');
  const byEngine = aggregate(instances, 'engine');

  await CostSnapshot.findOneAndUpdate(
    { date: startOfDay() },
    {
      $set: {
        totalCostPerMonth,
        totalInstances: instances.length,
        unusedInstances,
        potentialSavingsPerMonth,
        byProvider,
        byEngine,
      },
    },
    { upsert: true },
  );
}

export async function getLatestSnapshot() {
  return CostSnapshot.findOne({}).sort({ date: -1 }).lean();
}

export async function getSnapshots(limit = 30) {
  return CostSnapshot.find({}).sort({ date: 1 }).limit(limit).lean();
}

export async function getDashboardSummary() {
  const [latest, instances, totalUnused] = await Promise.all([
    getLatestSnapshot(),
    DatabaseInstance.find({}).lean(),
    DatabaseInstance.countDocuments({ isUnused: true }),
  ]);

  const totalCost = round2(
    instances.reduce((sum, i) => sum + (i.costPerMonth ?? 0), 0),
  );
  const savings = latest?.potentialSavingsPerMonth ?? 0;

  return {
    totalCostPerMonth: totalCost,
    totalInstances: instances.length,
    unusedInstances: totalUnused,
    potentialSavingsPerMonth: savings,
    latestSnapshot: latest ?? null,
  };
}

function aggregate(
  instances: { costPerMonth?: number; [key: string]: unknown }[],
  key: string,
) {
  const map = new Map<string, { cost: number; count: number }>();
  for (const inst of instances) {
    const bucket = String(inst[key] ?? 'unknown');
    const entry = map.get(bucket) ?? { cost: 0, count: 0 };
    entry.cost += inst.costPerMonth ?? 0;
    entry.count += 1;
    map.set(bucket, entry);
  }
  return Array.from(map.entries())
    .map(([name, { cost, count }]) => ({ [key]: name, cost: round2(cost), count }))
    .sort((a, b) => (b.cost as number) - (a.cost as number));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

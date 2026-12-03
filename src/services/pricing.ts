export interface CostEstimate {
  costPerHour: number;
  costPerMonth: number;
  currency: string;
}

// Approximate on-demand rates (USD). Replace with live pricing lookups
// (AWS/Azure/GCP pricing APIs) in production for greater accuracy.
const ENGINE_RATES: Record<string, { vcpuHour: number; memGbHour: number }> = {
  postgres: { vcpuHour: 0.08, memGbHour: 0.012 },
  mysql: { vcpuHour: 0.07, memGbHour: 0.011 },
  mongodb: { vcpuHour: 0.1, memGbHour: 0.014 },
  sqlserver: { vcpuHour: 0.12, memGbHour: 0.015 },
  mariadb: { vcpuHour: 0.06, memGbHour: 0.01 },
  redis: { vcpuHour: 0.05, memGbHour: 0.02 },
  oracle: { vcpuHour: 0.2, memGbHour: 0.02 },
  dynamodb: { vcpuHour: 0.0, memGbHour: 0.0 },
  cosmosdb: { vcpuHour: 0.09, memGbHour: 0.014 },
  cloudsql: { vcpuHour: 0.08, memGbHour: 0.012 },
};

const STORAGE_GB_MONTH = 0.1; // $0.10 per GB-month
const HOURS_PER_MONTH = 730;

export function estimateCost(
  engine: string,
  vcpus: number,
  memoryGb: number,
  storageGb: number,
): CostEstimate {
  const rate = ENGINE_RATES[engine] ?? { vcpuHour: 0.08, memGbHour: 0.012 };

  const computePerHour = vcpus * rate.vcpuHour + memoryGb * rate.memGbHour;
  const storagePerHour = (storageGb * STORAGE_GB_MONTH) / HOURS_PER_MONTH;

  const costPerHour = Math.max(computePerHour + storagePerHour, 0.01);
  const costPerMonth = costPerHour * HOURS_PER_MONTH;

  return {
    costPerHour: round2(costPerHour),
    costPerMonth: round2(costPerMonth),
    currency: 'USD',
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizeEngine(engine: string): string {
  const e = (engine ?? '').toLowerCase();
  if (e.startsWith('aurora-postgresql') || e === 'postgres' || e === 'postgresql') return 'postgres';
  if (e.startsWith('aurora-mysql') || e === 'mysql') return 'mysql';
  if (e.startsWith('mariadb')) return 'mariadb';
  if (e.startsWith('sqlserver') || e.startsWith('mssql')) return 'sqlserver';
  if (e.startsWith('oracle')) return 'oracle';
  if (e.includes('redis') || e.includes('elasticache')) return 'redis';
  if (e.includes('mongo') || e.includes('documentdb')) return 'mongodb';
  if (e.includes('dynamodb')) return 'dynamodb';
  if (e.includes('cosmos')) return 'cosmosdb';
  return e || 'unknown';
}

// Best-effort vCPU/memory derivation from instance-class strings across
// AWS (db.r6g.xlarge), Azure (Standard_D4s_v3) and GCP (n1-standard-4,
// db-custom-4-16384) naming conventions.
const SIZE_MAP: Record<string, { vcpus: number; memoryGb: number }> = {
  micro: { vcpus: 1, memoryGb: 1 },
  small: { vcpus: 1, memoryGb: 2 },
  medium: { vcpus: 2, memoryGb: 4 },
  large: { vcpus: 2, memoryGb: 8 },
  xlarge: { vcpus: 4, memoryGb: 16 },
  '2xlarge': { vcpus: 8, memoryGb: 32 },
  '3xlarge': { vcpus: 12, memoryGb: 48 },
  '4xlarge': { vcpus: 16, memoryGb: 64 },
  '8xlarge': { vcpus: 32, memoryGb: 128 },
  '12xlarge': { vcpus: 48, memoryGb: 192 },
  '16xlarge': { vcpus: 64, memoryGb: 256 },
  '24xlarge': { vcpus: 96, memoryGb: 384 },
};

export function parseInstanceClass(instanceClass: string): {
  vcpus: number;
  memoryGb: number;
} {
  const raw = instanceClass ?? '';

  // AWS RDS / ElastiCache style: *.xlarge
  for (const [size, spec] of Object.entries(SIZE_MAP)) {
    if (raw.toLowerCase().includes(size)) return spec;
  }

  // Azure style: Standard_D4s_v3 / Standard_E8s_v3
  const azureMatch = raw.match(/_(D|E|F|B|M)(\d+)/i);
  if (azureMatch) {
    const vcpus = Number(azureMatch[2]);
    const perCpu = /E/i.test(azureMatch[1]) ? 8 : 4;
    return { vcpus, memoryGb: vcpus * perCpu };
  }

  // GCP custom style: db-custom-4-16384
  const gcpCustom = raw.match(/custom-(\d+)-(\d+)/);
  if (gcpCustom) {
    return { vcpus: Number(gcpCustom[1]), memoryGb: Number(gcpCustom[2]) / 1024 };
  }

  // GCP standard style: n1-standard-4
  const gcpStandard = raw.match(/standard-(\d+)/);
  if (gcpStandard) {
    const vcpus = Number(gcpStandard[1]);
    return { vcpus, memoryGb: Math.round(vcpus * 3.75) };
  }

  return { vcpus: 2, memoryGb: 8 };
}

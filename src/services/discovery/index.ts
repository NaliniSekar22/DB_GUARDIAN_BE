import { ApiError } from '../../utils/ApiError.js';
import { AwsProvider } from './aws.provider.js';
import { AzureProvider } from './azure.provider.js';
import { GcpProvider } from './gcp.provider.js';
import { MongoDbProvider } from './mongodb.provider.js';
import type { CloudProvider } from './provider.interface.js';
import { SimulatedProvider } from './simulated.provider.js';

const providers: Record<string, CloudProvider> = {
  aws: new AwsProvider(),
  azure: new AzureProvider(),
  gcp: new GcpProvider(),
  mongodb: new MongoDbProvider(),
  simulated: new SimulatedProvider(),
};

export function getProvider(name: string): CloudProvider {
  const provider = providers[name];
  if (!provider) throw ApiError.badRequest(`Unknown provider: ${name}`);
  return provider;
}

export function listProviders() {
  return Object.values(providers).map((p) => ({
    name: p.name,
    available: p.available,
    unavailableReason: p.unavailableReason,
  }));
}

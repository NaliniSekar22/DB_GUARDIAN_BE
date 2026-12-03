import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { CloudAccount } from '../models/CloudAccount.js';
import { ApiError } from '../utils/ApiError.js';
import { getProvider, listProviders } from '../services/discovery/index.js';
import { runScan } from '../services/inventory.service.js';

const router = Router();

const providerEnum = z.enum(['aws', 'azure', 'gcp', 'mongodb', 'simulated']);

const createSchema = z.object({
  name: z.string().min(2).max(100),
  provider: providerEnum,
  credentials: z.record(z.any()).optional(),
  regions: z.array(z.string()).optional(),
});

const updateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  credentials: z.record(z.any()).optional(),
  regions: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (_req, res) => {
    const accounts = await CloudAccount.find({}).sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: accounts.map((a) => ({
        id: String(a._id),
        name: a.name,
        provider: a.provider,
        regions: a.regions,
        isActive: a.isActive,
        lastScanAt: a.lastScanAt,
        lastScanStatus: a.lastScanStatus,
        lastScanError: a.lastScanError,
        hasCredentials: Boolean(a.credentials && Object.keys(a.credentials).length > 0),
        createdAt: a.createdAt,
      })),
    });
  }),
);

const PROVIDER_LABELS: Record<string, string> = {
  aws: 'AWS (RDS / Aurora)',
  azure: 'Azure (SQL / Cosmos DB)',
  gcp: 'GCP (Cloud SQL)',
  mongodb: 'MongoDB (connection string)',
  simulated: 'Simulated (demo data)',
};

router.get(
  '/providers',
  authenticate,
  asyncHandler(async (_req, res) => {
    const providers = listProviders().map((p) => ({
      ...p,
      label: PROVIDER_LABELS[p.name] ?? p.name,
    }));
    res.json({ success: true, data: providers });
  }),
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate({ body: createSchema }),
  asyncHandler(async (req, res) => {
    const account = await CloudAccount.create({
      ...req.body,
      createdBy: req.user!.id,
    });
    res.status(201).json({ success: true, data: toPublic(account) });
  }),
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const account = await CloudAccount.findById(req.params.id);
    if (!account) throw ApiError.notFound('Account not found');
    res.json({ success: true, data: toPublic(account) });
  }),
);

router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validate({ body: updateSchema }),
  asyncHandler(async (req, res) => {
    const account = await CloudAccount.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
    });
    if (!account) throw ApiError.notFound('Account not found');
    res.json({ success: true, data: toPublic(account) });
  }),
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const account = await CloudAccount.findByIdAndDelete(req.params.id);
    if (!account) throw ApiError.notFound('Account not found');
    res.json({ success: true, data: { id: String(account._id) } });
  }),
);

router.post(
  '/:id/scan',
  authenticate,
  authorize('admin', 'analyst'),
  asyncHandler(async (req, res) => {
    const result = await runScan(req.params.id, 'manual');
    res.json({ success: true, data: result });
  }),
);

router.post(
  '/:id/test-connection',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const account = await CloudAccount.findById(req.params.id);
    if (!account) throw ApiError.notFound('Account not found');
    const provider = getProvider(account.provider);
    const result = await provider.testConnection(account);
    res.json({ success: true, data: result });
  }),
);

function toPublic(account: {
  _id: unknown;
  name: string;
  provider: string;
  regions?: string[];
  isActive: boolean;
  lastScanAt?: Date | null;
  lastScanStatus?: string;
  lastScanError?: string | null;
  credentials?: Record<string, unknown>;
  createdAt?: Date;
}) {
  return {
    id: String(account._id),
    name: account.name,
    provider: account.provider,
    regions: account.regions,
    isActive: account.isActive,
    lastScanAt: account.lastScanAt,
    lastScanStatus: account.lastScanStatus,
    lastScanError: account.lastScanError,
    hasCredentials: Boolean(account.credentials && Object.keys(account.credentials).length > 0),
    createdAt: account.createdAt,
  };
}

export default router;

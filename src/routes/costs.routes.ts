import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import {
  computeSnapshot,
  getDashboardSummary,
  getSnapshots,
} from '../services/cost.service.js';

const router = Router();

const snapshotsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(365).default(30),
});

router.get(
  '/summary',
  authenticate,
  asyncHandler(async (_req, res) => {
    const summary = await getDashboardSummary();
    res.json({ success: true, data: summary });
  }),
);

router.get(
  '/snapshots',
  authenticate,
  validate({ query: snapshotsQuery }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof snapshotsQuery>;
    const snapshots = await getSnapshots(q.limit);
    res.json({ success: true, data: snapshots });
  }),
);

router.post(
  '/snapshot/refresh',
  authenticate,
  asyncHandler(async (_req, res) => {
    await computeSnapshot();
    const summary = await getDashboardSummary();
    res.json({ success: true, data: summary });
  }),
);

export default router;

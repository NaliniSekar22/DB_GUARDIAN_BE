import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  listRecommendations,
  updateRecommendationStatus,
} from '../services/recommendation.service.js';

const router = Router();

const listQuery = z.object({
  status: z.string().optional(),
  type: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const statusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'APPLIED']),
});

router.get(
  '/',
  authenticate,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof listQuery>;
    const { items, total } = await listRecommendations({
      status: q.status,
      type: q.type,
      limit: q.limit,
      offset: q.offset,
    });
    res.json({
      success: true,
      data: { items: items.map((r) => ({ ...r, id: String(r._id) })), total },
    });
  }),
);

router.patch(
  '/:id/status',
  authenticate,
  authorize('admin', 'analyst'),
  validate({ body: statusSchema }),
  asyncHandler(async (req, res) => {
    const updated = await updateRecommendationStatus(
      req.params.id,
      req.body.status,
      req.user!.id,
    );
    if (!updated) {
      res.status(404).json({ success: false, message: 'Recommendation not found' });
      return;
    }
    res.json({ success: true, data: { ...updated.toObject(), id: String(updated._id) } });
  }),
);

export default router;

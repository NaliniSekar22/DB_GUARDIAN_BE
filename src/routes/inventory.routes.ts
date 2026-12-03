import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { DatabaseInstance } from '../models/DatabaseInstance.js';

const router = Router();

const listQuerySchema = z.object({
  provider: z.string().optional(),
  engine: z.string().optional(),
  isUnused: z.enum(['true', 'false']).optional(),
  region: z.string().optional(),
  search: z.string().optional(),
  sort: z.string().optional(), // e.g. costPerMonth, -costPerMonth, unusedScore
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

router.get(
  '/',
  authenticate,
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof listQuerySchema>;

    const filter: Record<string, unknown> = {};
    if (q.provider) filter.provider = q.provider;
    if (q.engine) filter.engine = q.engine;
    if (q.region) filter.region = q.region;
    if (q.isUnused) filter.isUnused = q.isUnused === 'true';
    if (q.search) filter.name = { $regex: q.search, $options: 'i' };

    const sortField = q.sort?.replace(/^-/, '') ?? 'costPerMonth';
    const sortDir = q.sort?.startsWith('-') ? -1 : 1;
    const allowedSort = ['costPerMonth', 'unusedScore', 'name', 'engine', 'createdAt', 'lastScanAt'];
    const sort: Record<string, 1 | -1> = allowedSort.includes(sortField)
      ? { [sortField]: sortDir }
      : { costPerMonth: -1 };

    const skip = (q.page - 1) * q.limit;

    const [items, total] = await Promise.all([
      DatabaseInstance.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(q.limit)
        .lean(),
      DatabaseInstance.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items: items.map((i) => ({ ...i, id: String(i._id) })),
        total,
        page: q.page,
        limit: q.limit,
        pages: Math.ceil(total / q.limit),
      },
    });
  }),
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const instance = await DatabaseInstance.findById(req.params.id).lean();
    if (!instance) {
      res.status(404).json({ success: false, message: 'Instance not found' });
      return;
    }
    res.json({ success: true, data: { ...instance, id: String(instance._id) } });
  }),
);

export default router;

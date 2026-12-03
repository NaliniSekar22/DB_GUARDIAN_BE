import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { alertService } from '../services/alert.service.js';

const router = Router();

const listQuery = z.object({
  severity: z.string().optional(),
  isRead: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

router.get(
  '/',
  authenticate,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof listQuery>;
    const result = await alertService.list({
      severity: q.severity,
      isRead: q.isRead !== undefined ? q.isRead === 'true' : undefined,
      limit: q.limit,
      offset: q.offset,
    });
    res.json({
      success: true,
      data: {
        items: result.items.map((a) => ({ ...a, id: String(a._id) })),
        total: result.total,
        unread: result.unread,
      },
    });
  }),
);

router.patch(
  '/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    const alert = await alertService.markRead(req.params.id);
    if (!alert) {
      res.status(404).json({ success: false, message: 'Alert not found' });
      return;
    }
    res.json({ success: true, data: { id: String(alert._id) } });
  }),
);

router.post(
  '/read-all',
  authenticate,
  asyncHandler(async (_req, res) => {
    const modified = await alertService.markAllRead();
    res.json({ success: true, data: { modified } });
  }),
);

export default router;

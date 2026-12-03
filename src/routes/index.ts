import { Router } from 'express';
import accountsRoutes from './accounts.routes.js';
import alertsRoutes from './alerts.routes.js';
import authRoutes from './auth.routes.js';
import costsRoutes from './costs.routes.js';
import inventoryRoutes from './inventory.routes.js';
import recommendationsRoutes from './recommendations.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/accounts', accountsRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/costs', costsRoutes);
router.use('/recommendations', recommendationsRoutes);
router.use('/alerts', alertsRoutes);

export default router;

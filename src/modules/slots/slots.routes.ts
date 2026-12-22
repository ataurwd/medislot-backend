import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { verifyRole } from '../../middlewares/role.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as slotsController from './slots.controller';
import { createBatchSlotsSchema, createSlotSchema, updateSlotSchema } from './slots.validation';

const router = Router();

router.use(verifyToken, verifyActiveUser, verifyRole('doctor'));

router.get('/me', slotsController.getMySlots);
router.post('/', validateRequest(createSlotSchema), slotsController.createSlot);
router.post('/batch', validateRequest(createBatchSlotsSchema), slotsController.createBatchSlots);
router.patch('/:id', validateRequest(updateSlotSchema), slotsController.updateSlot);
router.delete('/:id', slotsController.deleteSlot);

export const slotsRoutes = router;

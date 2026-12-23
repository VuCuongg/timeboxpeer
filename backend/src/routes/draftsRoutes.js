import { Router } from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import { getDraft, saveDraft } from '../controllers/draftsController.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()

router.use(authMiddleware)
router.get('/:topicId', asyncHandler(getDraft))
router.put('/:topicId', asyncHandler(saveDraft))

export default router

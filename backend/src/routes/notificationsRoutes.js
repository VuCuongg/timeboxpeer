import { Router } from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import { getNotification, listNotifications, markAllNotificationsRead } from '../controllers/notificationsController.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()

router.use(authMiddleware)
router.get('/', asyncHandler(listNotifications))
router.patch('/read-all', asyncHandler(markAllNotificationsRead))
router.get('/:id', asyncHandler(getNotification))

export default router

import { Router } from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import { createBookmark, deleteBookmark, listBookmarks } from '../controllers/bookmarksController.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()

router.use(authMiddleware)
router.get('/', asyncHandler(listBookmarks))
router.post('/', asyncHandler(createBookmark))
router.delete('/:id', asyncHandler(deleteBookmark))

export default router

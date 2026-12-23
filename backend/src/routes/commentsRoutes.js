import { Router } from 'express'
import { createComment, listAllComments, listSubmissionComments, toggleCommentLike } from '../controllers/commentsController.js'
import authMiddleware from '../middleware/authMiddleware.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()

router.use(authMiddleware)
router.get('/', asyncHandler(listAllComments))
router.get('/submission/:submissionId', asyncHandler(listSubmissionComments))
router.post('/', asyncHandler(createComment))
router.patch('/:commentId/like', asyncHandler(toggleCommentLike))

export default router

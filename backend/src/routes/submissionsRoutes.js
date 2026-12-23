import { Router } from 'express'
import {
  approveSubmission,
  createSubmission,
  listMySubmissions,
  listTopicSubmissions,
  peekSubmissions,
  listAllSubmissions,
  getSubmissionById,
  toggleSubmissionLike,
} from '../controllers/submissionsController.js'
import { requestAiFeedback } from '../controllers/aiFeedbackController.js'
import authMiddleware from '../middleware/authMiddleware.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()

router.get('/', authMiddleware, asyncHandler(listAllSubmissions))
router.get('/topic/:topicId', authMiddleware, asyncHandler(listTopicSubmissions))
router.get('/mine', authMiddleware, asyncHandler(listMySubmissions))
router.post('/:id/ai-feedback', authMiddleware, asyncHandler(requestAiFeedback))
router.get('/:id', authMiddleware, asyncHandler(getSubmissionById))
router.post('/', authMiddleware, asyncHandler(createSubmission))
router.patch('/:id/approve', authMiddleware, asyncHandler(approveSubmission))
router.patch('/:id/like', authMiddleware, asyncHandler(toggleSubmissionLike))
router.post('/peek/:topicId', authMiddleware, asyncHandler(peekSubmissions))
export default router

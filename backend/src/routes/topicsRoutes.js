import { Router } from 'express'
import {
  listTopics,
  createTopic,
  getTopic,
  startTopicLearning,
  updateTopic,
  approveTopic,
  rejectTopic,
  markTopicCompleted,
  resubmitTopic,
} from '../controllers/topicsController.js'
import multer from 'multer'
import authMiddleware from '../middleware/authMiddleware.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()
const upload = multer({ dest: 'uploads/resources/' })

router.get('/', asyncHandler(listTopics))
router.post('/', authMiddleware, asyncHandler(createTopic))
router.post('/:id/start', authMiddleware, asyncHandler(startTopicLearning))
router.get('/:id', asyncHandler(getTopic))
router.patch('/:id', authMiddleware, asyncHandler(updateTopic))
router.post('/:id/resubmit', authMiddleware, asyncHandler(resubmitTopic))
router.post('/:id/approve', authMiddleware, asyncHandler(approveTopic))
router.post('/:id/reject', authMiddleware, asyncHandler(rejectTopic))
router.post('/:id/mark-completed', authMiddleware, asyncHandler(markTopicCompleted))
router.post('/uploads', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' })
  const fileUrl = `/uploads/resources/${req.file.filename}`
  res.json({ url: fileUrl })
})
export default router

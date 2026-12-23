import { Router } from 'express'
import { register, login, forgotPassword, googleAuth, logout, me, changePassword, listUsers, getUserProfile, getUserStats, updateUserStatus } from '../controllers/authController.js'
import authMiddleware from '../middleware/authMiddleware.js'
import asyncHandler from '../middleware/asyncHandler.js'

const router = Router()


router.post('/register', asyncHandler(register))
router.post('/login', asyncHandler(login))
router.post('/forgot', asyncHandler(forgotPassword))
router.post('/google', asyncHandler(googleAuth))
router.post('/logout', asyncHandler(logout))
router.get('/me', authMiddleware, asyncHandler(me))
router.get('/users', authMiddleware, asyncHandler(listUsers))
router.get('/users/:id/stats', authMiddleware, asyncHandler(getUserStats))
router.get('/users/:id', authMiddleware, asyncHandler(getUserProfile))
router.patch('/users/:id/status', authMiddleware, asyncHandler(updateUserStatus))
router.post('/change-password', authMiddleware, asyncHandler(changePassword))

export default router

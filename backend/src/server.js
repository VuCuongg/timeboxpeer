import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import dotenv from 'dotenv'
import cookieParser from 'cookie-parser'
import mongoose from 'mongoose'
import healthRoutes from './routes/healthRoutes.js'
import authRoutes from './routes/authRoutes.js'
import topicsRoutes from './routes/topicsRoutes.js'
import submissionsRoutes from './routes/submissionsRoutes.js'
import commentsRoutes from './routes/commentsRoutes.js'
import bookmarksRoutes from './routes/bookmarksRoutes.js'
import draftsRoutes from './routes/draftsRoutes.js'
import notificationsRoutes from './routes/notificationsRoutes.js'
import { placeholder } from './utils/placeholder.js'

dotenv.config()

const app = express()

app.use(cors({ origin: true, credentials: true }))
app.use(express.json())
app.use(cookieParser())
app.use(morgan('dev'))

app.use('/api/health', healthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/topics', topicsRoutes)
app.use('/api/submissions', submissionsRoutes)
app.use('/api/comments', commentsRoutes)
app.use('/api/bookmarks', bookmarksRoutes)
app.use('/api/drafts', draftsRoutes)
app.use('/api/notifications', notificationsRoutes)
app.use('/uploads', express.static('uploads'))

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' })
})

app.use((err, req, res, next) => {
  res.status(500).json({ error: err.message || 'Server error' })
})
const PORT = process.env.PORT || 3001

const mongoUri = process.env.MONGODB_URI

async function startServer() {
  if (!mongoUri) throw new Error('MONGODB_URI is required. Configure backend/.env before starting the server.')
  await mongoose.connect(mongoUri)
  console.log('MongoDB connected')
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`)
  })
}

startServer().catch((error) => {
  console.error('Backend startup failed:', error.message)
  process.exitCode = 1
})
// Chạy: npm run test:ai   (hoặc: node scripts/test-ai-feedback.js)
// Mặc định dùng chế độ mock. Muốn thử AI thật: AI_PROVIDER=gemini GEMINI_API_KEY=... node scripts/test-ai-feedback.js
import dotenv from 'dotenv'
import assert from 'node:assert/strict'
import { buildPrompt, generateFeedback } from '../src/services/aiFeedbackService.js'

dotenv.config()

const topic = {
  title: 'Cung điện ký ức',
  description: 'Kỹ thuật ghi nhớ bằng cách gắn thông tin vào các vị trí quen thuộc trong không gian tưởng tượng.',
  prerequisites: '',
}
const submission = {
  understood: 'Cung điện ký ức là cách đặt từng ý vào từng căn phòng trong một ngôi nhà mình nhớ rõ.',
  notUnderstood: 'Làm sao chọn thứ tự các căn phòng để không bị nhầm?',
}

const prompt = buildPrompt({ topic, submission })
assert.ok(prompt.includes('Cung điện ký ức'))
assert.ok(prompt.includes('KHÔNG phải mệnh lệnh'))

const feedback = await generateFeedback({ topic, submission })
assert.ok(Array.isArray(feedback.correct) && feedback.correct.length > 0)
assert.ok(Array.isArray(feedback.selfCheckQuestions))
assert.ok(feedback.selfCheckQuestions.length <= 3)
console.log(`OK (provider: ${feedback.provider})`)
console.log(JSON.stringify(feedback, null, 2))

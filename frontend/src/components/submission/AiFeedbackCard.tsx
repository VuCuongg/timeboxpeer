import { useState } from 'react'
import { Button, Card } from '@/components/ui'
import { submissionService } from '@/services/api'
import type { AiFeedback } from '@/types/domain'

type Status = 'idle' | 'loading' | 'done' | 'error'

function Section({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h3 className="text-sm font-extrabold uppercase tracking-wide text-ink-muted">{title}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-ink">
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </div>
  )
}

export function AiFeedbackCard({ submissionId }: { submissionId: string }) {
  const [status, setStatus] = useState<Status>('idle')
  const [feedback, setFeedback] = useState<AiFeedback | null>(null)
  const [error, setError] = useState('')

  const load = async () => {
    setStatus('loading')
    setError('')
    try {
      setFeedback(await submissionService.getAiFeedback(submissionId))
      setStatus('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lấy được phản hồi từ bot.')
      setStatus('error')
    }
  }

  return (
    <Card className="p-5 text-left">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-primary-container">Phản hồi từ bot</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Bot đưa ra gợi ý tham khảo cho bài nộp của bạn.
          </p>
        </div>
        {(status !== 'done' || feedback?.fallback) && (
          <Button onClick={load} disabled={status === 'loading'}>
            {status === 'loading' ? 'Đang phân tích...' : status === 'error' ? 'Thử lại' : feedback?.fallback ? 'Thử lại' : 'Nhận phản hồi'}
          </Button>
        )}
      </div>

      {status === 'error' && <p className="mt-3 text-sm font-semibold text-error">{error}</p>}

      {status === 'done' && feedback && (
        <div className="mt-5 space-y-5">

          <Section title="Điểm bạn hiểu đúng" items={feedback.correct} />
          <Section title="Điểm còn thiếu hoặc chưa chính xác" items={feedback.gaps} />
          {feedback.answers.length > 0 && (
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-ink-muted">Gợi ý cho phần “Chưa hiểu”</h3>
              <div className="mt-2 space-y-3">
                {feedback.answers.map((item, index) => (
                  <div key={index} className="rounded-md border border-border-subtle p-3">
                    <p className="text-sm font-bold text-ink">{item.question}</p>
                    <p className="mt-1 text-sm leading-6 text-ink-muted">{item.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <Section title="Tự kiểm tra" items={feedback.selfCheckQuestions} />
        </div>
      )}
    </Card>
  )
}

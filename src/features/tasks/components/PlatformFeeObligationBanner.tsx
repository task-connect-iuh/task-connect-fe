import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { getMyPlatformFeeObligations } from '../../../api/tasks.ts'
import type { MyPlatformFeeObligation } from '../../../api/tasks.ts'
import { formatVnd } from '../../chat/chatFormat.ts'

/**
 * Banner nhac Tasker con no phi nen tang (luong "tra tien mat", quyet dinh nguoi dung 2026-10-15) -
 * doc GET /tasks/applications/my-platform-fee-obligations, chi hien khi co it nhat 1 khoan con
 * PENDING/OVERDUE. Dat o dau TaskerOverview (OverviewPage.tsx) va TaskerJobsPage.tsx de Tasker
 * thay ngay ca khi khong tu mo dung trang chi tiet cong viec lien quan - nut "Xem va thanh toan"
 * dieu huong sang dung viec do (TaskerJobDetailPage.tsx), noi da co the day du voi nut "Thanh
 * toan" that qua PayOS (xem PostAssignmentFlow.tsx).
 */
export function PlatformFeeObligationBanner() {
  const navigate = useNavigate()
  const [obligations, setObligations] = useState<MyPlatformFeeObligation[] | null>(null)

  useEffect(() => {
    getMyPlatformFeeObligations().then(setObligations).catch(() => setObligations(null))
  }, [])

  if (!obligations || obligations.length === 0) return null

  const hasOverdue = obligations.some((o) => o.status === 'OVERDUE')
  const totalAmount = obligations.reduce((sum, o) => sum + o.amount, 0)
  // Khoan gan han nhat (da sap xep theo dueAt tang dan tu BE) - dieu huong "Xem va thanh toan" sang dung viec nay.
  const nearest = obligations[0]

  return (
    <Alert
      tone={hasOverdue ? 'danger' : 'warning'}
      title={hasOverdue
        ? `Bạn đang quá hạn nộp phí nền tảng (${formatVnd(totalAmount)})`
        : `Bạn cần nộp phí nền tảng ${formatVnd(totalAmount)} cho ${obligations.length > 1 ? `${obligations.length} việc` : '1 việc'}`}
      action={nearest.taskId && (
        <Button size="sm" variant="secondary" onClick={() => navigate(`/viec-cua-toi/${nearest.taskId}`)}>
          Xem và thanh toán
        </Button>
      )}
    >
      {hasOverdue
        ? 'Quá hạn thì bạn không nhận được việc mới cho đến khi nộp xong.'
        : `Hạn nộp gần nhất: ${new Date(nearest.dueAt).toLocaleString('vi-VN')}. Việc trả tiền mặt nên bạn tự nộp phần phí nền tảng, không phải hệ thống trừ sẵn.`}
    </Alert>
  )
}

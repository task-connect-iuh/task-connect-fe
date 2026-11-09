import { Badge } from '@ds/components/core/Badge'
import { Card } from '@ds/components/core/Card'
import type { ComplaintSummary } from '../../../api/complaint.ts'
import { formatChatTime } from '../../chat/chatFormat.ts'

function formatShortDateTime(timestamp: string): string {
  const d = new Date(timestamp)
  return `${d.getDate()}/${d.getMonth() + 1} · ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

interface ComplaintClosedSummaryCardProps {
  complaint: ComplaintSummary
  viewerIsPoster: boolean
  taskerName: string
  posterName: string
}

/**
 * The ket luan cho khieu nai da dong KHONG kem RefundObligation - 3 truong hop: REJECTED (Admin
 * tu choi), AGREED/RESOLVED voi outcome REDO_NO_REFUND (lam lai, khong hoan tien), va WITHDRAWN
 * (nguoi khieu nai tu rut). RefundObligationCard.tsx chi xu ly truong hop CO nghia vu hoan tien -
 * component nay la ban "khong tien" tuong ung, dat cung vi tri (cot chinh, rong) thay cho 3 Alert
 * nho truoc day (xem KhieuNaiDetailPage.tsx).
 */
export function ComplaintClosedSummaryCard({ complaint, viewerIsPoster, taskerName, posterName }: ComplaintClosedSummaryCardProps) {
  const decidedAt = complaint.updatedAt
  const otherPartyName = viewerIsPoster ? taskerName : posterName

  if (complaint.status === 'WITHDRAWN') {
    return (
      <Card padding="var(--sp-5)">
        <Badge tone="neutral" icon="undo-2" style={{ marginBottom: 'var(--sp-3)' }}>
          Đã rút {formatShortDateTime(decidedAt)}
        </Badge>
        <h3 style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-lg)', fontWeight: 'var(--fw-black)', lineHeight: 1.35 }}>
          {viewerIsPoster ? 'Bạn đã rút khiếu nại này' : `${posterName} đã rút khiếu nại này`}
        </h3>
        <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>
          Khiếu nại đã đóng, không còn nghĩa vụ hoàn tiền nào phát sinh. Booking này không thể mở khiếu nại mới.
        </p>
      </Card>
    )
  }

  if (complaint.status === 'REJECTED') {
    return (
      <Card padding="var(--sp-5)">
        <Badge tone="neutral" icon="gavel" style={{ marginBottom: 'var(--sp-3)' }}>
          Đã phán xử {formatShortDateTime(decidedAt)}
        </Badge>
        <h3 style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-lg)', fontWeight: 'var(--fw-black)', lineHeight: 1.35 }}>
          Admin từ chối khiếu nại {viewerIsPoster ? 'của bạn' : `của ${posterName}`}
        </h3>
        <p style={{ margin: complaint.verdictReason ? '0 0 var(--sp-4)' : 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>
          Không có nghĩa vụ hoàn tiền nào phát sinh từ khiếu nại này.
        </p>
        {complaint.verdictReason && (
          <Card tone="sunken" padding="var(--sp-4)">
            <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>LÝ DO TỪ ADMIN</div>
            <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{complaint.verdictReason}</p>
          </Card>
        )}
      </Card>
    )
  }

  const viaAdmin = complaint.status === 'RESOLVED'
  return (
    <Card padding="var(--sp-5)">
      <Badge tone="success" icon={viaAdmin ? 'gavel' : 'handshake'} style={{ marginBottom: 'var(--sp-3)' }}>
        {viaAdmin ? `Đã phân xử ${formatShortDateTime(decidedAt)}` : `Đã thống nhất ${formatShortDateTime(decidedAt)}`}
      </Badge>
      <h3 style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-lg)', fontWeight: 'var(--fw-black)', lineHeight: 1.35 }}>
        {viaAdmin ? 'Admin quyết định' : `Bạn và ${otherPartyName} đã đồng ý`} làm lại công việc, không hoàn tiền
      </h3>
      <p style={{ margin: complaint.verdictReason ? '0 0 var(--sp-4)' : 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>
        Khiếu nại đã đóng lúc {formatChatTime(decidedAt)}. Không có khoản hoàn tiền nào cần thanh toán.
      </p>
      {viaAdmin && complaint.verdictReason && (
        <Card tone="sunken" padding="var(--sp-4)">
          <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>LÝ DO TỪ ADMIN</div>
          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{complaint.verdictReason}</p>
        </Card>
      )}
    </Card>
  )
}

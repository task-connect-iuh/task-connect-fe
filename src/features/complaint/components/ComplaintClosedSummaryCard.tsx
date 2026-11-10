import { Badge } from '@ds/components/core/Badge'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import type { ComplaintSummary } from '../../../api/complaint.ts'
import { formatChatTime } from '../../chat/chatFormat.ts'
import { ReworkItemRow } from './ReworkItemRow.tsx'

function formatShortDateTime(timestamp: string): string {
  const d = new Date(timestamp)
  return `${d.getDate()}/${d.getMonth() + 1} · ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

interface ComplaintClosedSummaryCardProps {
  complaint: ComplaintSummary
  viewerIsPoster: boolean
  taskerName: string
  posterName: string
  // Them 2026-11-10 (phan hoi nguoi dung - thiet ke lai man dong voi outcome lam lai giong
  // "hinh 2": banner tien do + danh sach hang muc, thay vi 1 doan text phang) - lay tu Booking
  // (bookingStatus/reworkDueAt/...) da duoc KhieuNaiDetailPage fetch san, khong can API moi.
  isInRework?: boolean
  reworkDueAt?: string | null
  reworkSubmittedAt?: string | null
  reworkReviewDueAt?: string | null
}

function formatDurationUntil(timestamp: string): string {
  const diffMs = new Date(timestamp).getTime() - Date.now()
  if (diffMs <= 0) return 'Đã hết hạn'
  const hours = Math.floor(diffMs / (1000 * 60 * 60))
  const days = Math.floor(hours / 24)
  if (days > 0) return `${days} ngày ${hours % 24} giờ`
  return `${hours} giờ`
}

/**
 * The ket luan cho khieu nai da dong KHONG kem RefundObligation - 3 truong hop: REJECTED (Admin
 * tu choi), AGREED/RESOLVED voi outcome REDO_NO_REFUND (lam lai, khong hoan tien), va WITHDRAWN
 * (nguoi khieu nai tu rut). RefundObligationCard.tsx chi xu ly truong hop CO nghia vu hoan tien -
 * component nay la ban "khong tien" tuong ung, dat cung vi tri (cot chinh, rong) thay cho 3 Alert
 * nho truoc day (xem KhieuNaiDetailPage.tsx).
 */
export function ComplaintClosedSummaryCard({ complaint, viewerIsPoster, taskerName, posterName, isInRework, reworkDueAt, reworkSubmittedAt, reworkReviewDueAt }: ComplaintClosedSummaryCardProps) {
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
  const reworkItems = complaint.reworkItems ?? []
  // 3 trang thai chung cho CA danh sach hang muc (khong co du lieu tung hang muc rieng, xem
  // ReworkItemRow.tsx) - suy ra tu Booking.rework*: chua nop -> cho nghiem thu -> da hoan tat.
  const itemStatus = !isInRework
    ? { label: 'Đã xác nhận', tone: 'success' as const }
    : reworkSubmittedAt
      ? { label: 'Chờ xác nhận', tone: 'warning' as const }
      : { label: 'Chưa nộp', tone: 'neutral' as const }
  const bannerText = !isInRework
    ? 'Đã hoàn tất làm lại, không hoàn tiền'
    : reworkSubmittedAt
      ? `${taskerName} đã nộp kết quả làm lại — đang chờ ${viewerIsPoster ? 'bạn' : posterName} nghiệm thu${reworkReviewDueAt ? ` (còn ${formatDurationUntil(reworkReviewDueAt)})` : ''}`
      : `${taskerName} đang làm lại theo thỏa thuận${reworkDueAt ? ` — hạn nộp còn ${formatDurationUntil(reworkDueAt)}` : ''}`

  return (
    <Card padding="var(--sp-5)">
      <Badge tone="success" icon={viaAdmin ? 'gavel' : 'handshake'} style={{ marginBottom: 'var(--sp-3)' }}>
        {viaAdmin ? `Đã phân xử ${formatShortDateTime(decidedAt)}` : `Đã thống nhất ${formatShortDateTime(decidedAt)}`}
      </Badge>
      <h3 style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-lg)', fontWeight: 'var(--fw-black)', lineHeight: 1.35 }}>
        {viaAdmin ? 'Admin quyết định' : `Bạn và ${otherPartyName} đã đồng ý`} làm lại công việc, không hoàn tiền
      </h3>

      <div
        className="flex items-center gap-2"
        style={{
          background: 'var(--info-tint)',
          border: `var(--bw-hair) solid var(--slate-100)`,
          borderRadius: 'var(--r-md)',
          padding: 'var(--sp-3) var(--sp-4)',
          marginBottom: reworkItems.length > 0 ? 'var(--sp-3)' : 'var(--sp-2)',
        }}
      >
        <Icon name="refresh-cw" size={16} style={{ flex: 'none', color: 'var(--slate-500)' }} />
        <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.45 }}>{bannerText}</span>
      </div>

      {reworkItems.length > 0 && (
        <div className="flex flex-col gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
          {reworkItems.map((item, i) => (
            <ReworkItemRow key={i} index={i} label={item} statusLabel={itemStatus.label} statusTone={itemStatus.tone} />
          ))}
        </div>
      )}

      <p style={{ margin: complaint.verdictReason ? '0 0 var(--sp-4)' : 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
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

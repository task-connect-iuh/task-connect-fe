import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Icon } from '@ds/components/core/Icon'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import type { ComplaintSummary, RefundObligationSummary } from '../../../api/complaint.ts'
import { formatChatTime, formatVnd } from '../../chat/chatFormat.ts'
import { REFUND_OBLIGATION_STATUS_LABEL, REFUND_OBLIGATION_STATUS_TONE } from '../complaintFormat.ts'

function formatShortDateTime(timestamp: string): string {
  const d = new Date(timestamp)
  return `${d.getDate()}/${d.getMonth() + 1} · ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

function formatCountdown(dueAt: string): string | null {
  const diffMs = new Date(dueAt).getTime() - Date.now()
  if (diffMs <= 0) return null
  const hours = Math.floor(diffMs / (1000 * 60 * 60))
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  return days > 0 ? `còn ${days} ngày ${remainingHours} giờ` : `còn ${hours} giờ`
}

function TimelineStep({ done, active, danger, icon, label, meta, last }: {
  done: boolean
  active?: boolean
  danger?: boolean
  icon: string
  label: string
  meta: string
  last?: boolean
}) {
  const fg = danger ? 'var(--clay-500)' : active ? 'var(--amber-700)' : done ? 'var(--teal-700)' : 'var(--text-faint)'
  const bg = danger ? 'var(--danger-tint)' : active ? 'var(--money-tint)' : done ? 'var(--success-tint)' : 'var(--paper-1)'
  return (
    <div className="flex gap-3" style={{ alignItems: 'stretch' }}>
      <div className="flex flex-col items-center" style={{ flex: 'none' }}>
        <span style={{
          width: 28, height: 28, flex: 'none', borderRadius: '50%', background: bg, color: fg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon name={done ? 'check' : icon} size={14} />
        </span>
        {!last && (
          <div style={{ width: 2, flexGrow: 1, margin: '4px 0', background: done ? 'var(--teal-700)' : 'var(--border-subtle)' }} />
        )}
      </div>
      <div className="flex flex-col" style={{ paddingBottom: last ? 0 : 'var(--sp-4)' }}>
        <span style={{ fontSize: 'var(--fs-sm)', fontWeight: active ? 'var(--fw-bold)' : 'var(--fw-medium)', color: 'var(--text-title)' }}>{label}</span>
        <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: danger ? 'var(--danger)' : 'var(--text-muted)' }}>{meta}</span>
      </div>
    </div>
  )
}

interface RefundObligationCardProps {
  obligation: RefundObligationSummary
  complaint: ComplaintSummary
  viewerIsPoster: boolean
  taskerName: string
  posterName: string
  /** Chi dung o goc nhin Poster - nhan ngan hang nhan hoan, null neu chua tra ve kip. */
  refundBankLabel: string | null
  busy: boolean
  onPay: () => void
  /** Mo trang chi tiet khieu nai de xem ly do Admin phan xu - chi dung khi viaAdmin (goc nhin Tasker, xem ThuNhapPage.tsx). */
  onViewDecision?: () => void
}

/**
 * The hoan tien giau nghia vu PayOS cho 1 khieu nai da AGREED (thuong luong, khong Admin) hoac
 * RESOLVED (Admin phan xu) - thay 2 cho truoc day chi hien 1 Alert don gian (sidebar
 * KhieuNaiDetailPage, banner ThuNhapPage), khong du ro de nguoi dung nhan ra can hanh dong (yeu
 * cau nguoi dung kem 3 anh mau 2026-11-07). Hai goc nhin khac nhau hoan toan: Poster thay khung
 * "sap nhan tien", Tasker thay khung "phai tra tien" - dung chung 1 component, re nhanh bang
 * viewerIsPoster de khong lap code hien thi tien/mo ta.
 */
export function RefundObligationCard({
  obligation, complaint, viewerIsPoster, taskerName, posterName, refundBankLabel, busy, onPay, onViewDecision,
}: RefundObligationCardProps) {
  const viaAdmin = complaint.status === 'RESOLVED'
  const decidedAt = complaint.updatedAt
  const overdue = obligation.status === 'OVERDUE'
  const settled = obligation.status === 'REFUNDED_TO_POSTER'
  const canPay = obligation.status === 'PENDING_PAYMENT' || overdue
  const countdown = obligation.status === 'PENDING_PAYMENT' ? formatCountdown(obligation.dueAt) : null

  if (viewerIsPoster) {
    return (
      <Card tone="money" padding="var(--sp-5)">
        <Badge tone={REFUND_OBLIGATION_STATUS_TONE[obligation.status]} icon={viaAdmin ? 'gavel' : 'handshake'} style={{ marginBottom: 'var(--sp-3)' }}>
          {viaAdmin ? `Đã phân xử ${formatShortDateTime(decidedAt)}` : `Đã thống nhất ${formatShortDateTime(decidedAt)}`}
        </Badge>
        <h3 style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-lg)', fontWeight: 'var(--fw-black)', lineHeight: 1.35 }}>
          {viaAdmin ? 'Admin quyết định hoàn' : `${taskerName} đồng ý hoàn`} {formatVnd(obligation.totalRefundAmount)} cho bạn
        </h3>
        <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>
          {settled
            ? `Toàn bộ ${formatVnd(obligation.totalRefundAmount)} đã được chuyển về tài khoản của bạn.`
            : `${taskerName} có đến ${formatChatTime(obligation.dueAt)} để trả phần của mình. Ngay khi TaskConnect nhận đủ, toàn bộ ${formatVnd(obligation.totalRefundAmount)} được chuyển về tài khoản của bạn.`}
        </p>
        {viaAdmin && complaint.verdictReason && (
          <Card tone="sunken" padding="var(--sp-4)" style={{ marginBottom: 'var(--sp-4)' }}>
            <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>LÝ DO TỪ ADMIN</div>
            <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{complaint.verdictReason}</p>
          </Card>
        )}
        <div style={{
          background: 'var(--surface-card)', border: 'var(--bw) solid var(--amber-200)',
          borderRadius: 'var(--r-lg)', padding: 'var(--sp-4)', boxShadow: 'var(--shadow-raise)',
        }}>
          <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>HOÀN TIỀN VỀ TÀI KHOẢN CỦA BẠN</div>
          {refundBankLabel && (
            <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
              <Icon name="landmark" size={16} style={{ color: 'var(--text-muted)' }} />
              <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>{refundBankLabel}</span>
            </div>
          )}
          <MoneyAmount value={obligation.totalRefundAmount} tone="money" size="md" style={{ marginBottom: 'var(--sp-3)' }} />
          <DataRow label={`${taskerName.toUpperCase()} TRẢ`} value={formatVnd(obligation.taskerPaymentAmount)} numeric />
          <DataRow label="TASKCONNECT HOÀN PHÍ" value={formatVnd(obligation.platformContributionAmount)} numeric style={{ borderBottom: 'none' }} />
        </div>
        <div className="flex flex-col" style={{ marginTop: 'var(--sp-4)' }}>
          <TimelineStep done icon="gavel" label={viaAdmin ? 'Admin ra phán quyết' : 'Hai bên thống nhất'} meta={formatChatTime(decidedAt)} />
          <TimelineStep
            done={!canPay}
            active={canPay}
            danger={overdue}
            icon="hand-coins"
            label={`${taskerName} trả khoản hoàn`}
            meta={obligation.paidAt ? `Đã trả ${formatChatTime(obligation.paidAt)}` : `Hạn ${formatChatTime(obligation.dueAt)}`}
          />
          <TimelineStep
            done={settled}
            active={obligation.status === 'PAID'}
            icon="arrow-down-to-line"
            label={`Chuyển về ${refundBankLabel ?? 'tài khoản của bạn'}`}
            meta={obligation.refundedAt ? `Đã chuyển ${formatChatTime(obligation.refundedAt)}` : 'Ngay khi nhận đủ'}
            last
          />
        </div>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {canPay && (
        <Alert tone={overdue ? 'danger' : 'warning'} title={overdue ? 'Đã quá hạn thanh toán' : 'Cần thanh toán khoản hoàn tiền'}>
          {overdue
            ? 'Bạn đã quá hạn trả khoản hoàn tiền này. Bạn sẽ không ứng tuyển được việc mới cho đến khi trả xong, và phần còn thiếu sẽ bị trừ vào lần thanh toán kế tiếp.'
            : `Bạn có 1 khoản hoàn tiền cần trả trước ${formatChatTime(obligation.dueAt)}.`}
        </Alert>
      )}
      <Card padding="var(--sp-5)">
        <div className="flex items-center justify-between gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
          <span className="tc-label">Khoản hoàn tiền phải trả</span>
          <Badge tone={REFUND_OBLIGATION_STATUS_TONE[obligation.status]}>{REFUND_OBLIGATION_STATUS_LABEL[obligation.status]}</Badge>
        </div>
        <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>
          {viaAdmin ? `Admin quyết định hoàn tiền cho ${posterName}` : `Bạn và ${posterName} đã thống nhất hoàn tiền`} lúc {formatChatTime(decidedAt)}.
          {viaAdmin && onViewDecision && (
            <Button variant="ghost" size="sm" icon="gavel" onClick={onViewDecision} style={{ marginLeft: 'var(--sp-2)' }}>
              Xem quyết định
            </Button>
          )}
        </p>
        <DataRow label="TỔNG HOÀN" value={formatVnd(obligation.totalRefundAmount)} numeric strong />
        <DataRow label="TASKCONNECT HOÀN PHÍ" value={formatVnd(obligation.platformContributionAmount)} numeric />
        <DataRow label="BẠN TRẢ" value={formatVnd(obligation.taskerPaymentAmount)} numeric strong style={{ borderBottom: 'none' }} />
        {canPay && (
          <>
            <Button variant="money" icon="credit-card" block disabled={busy} onClick={onPay} style={{ marginTop: 'var(--sp-4)' }}>
              {busy ? 'Đang tạo link…' : `Thanh toán ${formatVnd(obligation.taskerPaymentAmount)} qua PayOS`}
            </Button>
            {countdown && (
              <p className="tc-num" style={{ margin: 'var(--sp-2) 0 0', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', textAlign: 'center' }}>
                Hạn {formatChatTime(obligation.dueAt)} — {countdown}
              </p>
            )}
          </>
        )}
        {obligation.status === 'PAID' && (
          <Alert tone="info" title="Đã trả xong phần của bạn" style={{ marginTop: 'var(--sp-4)' }}>
            Đang chờ TaskConnect chuyển khoản hoàn về cho {posterName}.
          </Alert>
        )}
        {settled && (
          <Alert tone="success" title="Đã hoàn tất" style={{ marginTop: 'var(--sp-4)' }}>
            Khoản hoàn tiền đã được chuyển về cho {posterName}.
          </Alert>
        )}
      </Card>
      {overdue && (
        <Card tone="sunken" padding="var(--sp-4)">
          <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>NẾU TIẾP TỤC QUÁ HẠN</div>
          <ol style={{ margin: 0, paddingLeft: 'var(--sp-5)', fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.6 }}>
            <li>Bạn không ứng tuyển được việc mới cho đến khi trả xong.</li>
            <li>Phần còn thiếu bị trừ thẳng vào lần thanh toán kế tiếp của bạn.</li>
          </ol>
        </Card>
      )}
    </div>
  )
}

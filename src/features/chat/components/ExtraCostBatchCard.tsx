import { useEffect, useState } from 'react'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Icon } from '@ds/components/core/Icon'
import type { ChatMessageResponse } from '../../../api/chat.ts'
import { EXTRA_COST_WITHDRAW_REASON_LABEL, type ExtraCostBatchStatus } from '../../../api/tasks.ts'
import { formatChatTime, formatVnd } from '../chatFormat.ts'
import { ImageLightbox } from './ImageLightbox.tsx'
import { MessageActionsRow } from './MessageActionsRow.tsx'
import { ReactionsBar } from './ReactionsBar.tsx'

interface ExtraCostBatchCardProps {
  message: ChatMessageResponse
  viewerAccountId: string
  busy: boolean
  onApprove: () => void
  onReject: () => void
  // Thu hoi NHANH khi batch con PENDING (ly do tuy chon, khong can modal) - khac
  // onOpenWithdrawReason ben duoi (batch da APPROVED, bat buoc chon ly do qua modal rieng).
  onWithdraw: () => void
  onOpenConfirmPrice: () => void
  onOpenWithdrawReason: () => void
  // Rieng cho cum icon tha cam xuc/ghim/tra loi, xem comment tren PriceProposalCardProps -
  // KHONG co thu hoi.
  messageActionsBusy: boolean
  onReply: () => void
  onReact: (emoji: string) => void
  onPin: () => void
  onUnpin: () => void
  // Hoi thoai da dong: chi xem, an het nut Dong y/Tu choi/Thu hoi va cum icon tuong tac.
  readOnly?: boolean
}

const STATUS_BADGE: Record<ExtraCostBatchStatus, { tone: 'warning' | 'success' | 'neutral' | 'danger' | 'money'; icon: string; label: string }> = {
  PENDING: { tone: 'warning', icon: 'clock', label: 'Chờ duyệt' },
  APPROVED: { tone: 'success', icon: 'check', label: 'Đã đồng ý khoảng giá' },
  // Them 2026-10-31 (mo hinh khoang gia + xac nhan gia thuc te) - chi CONFIRMED moi tinh vao tong.
  CONFIRMED: { tone: 'money', icon: 'receipt', label: 'Đã xác nhận giá' },
  REJECTED: { tone: 'danger', icon: 'x', label: 'Đã từ chối' },
  WITHDRAWN: { tone: 'neutral', icon: 'undo-2', label: 'Đã thu hồi' },
  // Batch APPROVED ma qua 6h chua xac nhan gia (hoac phien "Nap" cu lien quan het han 15 phut
  // chua thanh toan) - he thong tu revert ve day (lazy, xem TaskExtraCostService.buildSummary()).
  EXPIRED: { tone: 'neutral', icon: 'clock-alert', label: 'Hết hạn xác nhận giá' },
}

function rangeLabel(minAmount: number, maxAmount: number) {
  return `${formatVnd(minAmount)} – ${formatVnd(maxAmount)}`
}

// Hien dang "Con Xh Yp de xac nhan gia" tu confirmDeadlineAt - chi la hien thi, KHONG tu chuyen
// trang thai o FE (batch van APPROVED tren man hinh cho den khi BE tra ve EXPIRED ở lan doc tiep
// theo, xem Javadoc TaskExtraCostService.buildSummary() - lazy-expire, khong co job rieng).
function formatCountdown(deadlineIso: string, now: number): string | null {
  const left = new Date(deadlineIso).getTime() - now
  if (left <= 0) return null
  const hours = Math.floor(left / 3_600_000)
  const minutes = Math.floor((left % 3_600_000) / 60_000)
  return `Còn ${hours}h${String(minutes).padStart(2, '0')}p để xác nhận giá`
}

/**
 * The tin nhan EXTRA_COST_BATCH ngay trong khung chat (them 2026-10-03, doi sang mo hinh khoang
 * gia + xac nhan gia thuc te 2026-10-31, yeu cau nguoi dung) - cung bo cuc voi PriceProposalCard.tsx.
 * message.extraCostBatch LUON la du lieu TUOI tu BE (doc qua TaskFacade.findExtraCostBatch() moi
 * lan GET/push, xem Javadoc ChatMessageResponse) - component nay chi hien thi, khong tu tinh toan
 * them. "mine" (nguoi gui = Tasker, nguoi duy nhat dang duoc batch) quyet dinh nhom nut hien ra:
 * Poster thay Dong y/Tu choi (PENDING) hoac ghi chu cho (APPROVED); Tasker thay Thu hoi (PENDING)
 * hoac Xac nhan gia thuc te/Huy khoan nay (APPROVED).
 */
export function ExtraCostBatchCard({
  message, viewerAccountId, busy, onApprove, onReject, onWithdraw, onOpenConfirmPrice, onOpenWithdrawReason,
  messageActionsBusy, onReply, onReact, onPin, onUnpin, readOnly = false,
}: ExtraCostBatchCardProps) {
  const [lightbox, setLightbox] = useState<{ gallery: 'photo' | 'receipt'; index: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const mine = message.senderAccountId === viewerAccountId
  const batch = message.extraCostBatch
  const approvedDeadline = batch?.status === 'APPROVED' ? batch.confirmDeadlineAt : null

  // Cap nhat moi phut de dong ho tren badge "Con Xh Yp" khong dung yen - khong can chinh xac
  // toi giay nhu ThanhToanTamGiuPage.tsx (han 6h, khong phai 15p). Hook phai goi KHONG dieu kien
  // (truoc early-return "!batch" ben duoi) - vi pham rules-of-hooks neu dat sau return.
  useEffect(() => {
    if (!approvedDeadline) return
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [approvedDeadline])

  if (!batch) return null
  const pending = batch.status === 'PENDING'
  const approved = batch.status === 'APPROVED'
  const confirmed = batch.status === 'CONFIRMED'
  const tinted = pending || approved
  const badge = STATUS_BADGE[batch.status]
  const photoItems = batch.items.filter((item) => item.photoUrl != null)
  const receiptItems = confirmed ? batch.items.filter((item) => item.receiptPhotoUrl != null) : []
  const pinned = !!message.pinnedAt

  const countdownLabel = approved && batch.confirmDeadlineAt ? formatCountdown(batch.confirmDeadlineAt, now) : null
  const totalMin = batch.items.reduce((s, it) => s + it.minAmount, 0)
  const totalMax = batch.items.reduce((s, it) => s + it.maxAmount, 0)
  const confirmedTotal = confirmed ? batch.totalAmount ?? 0 : null

  const quickActions = readOnly ? null : (
    <MessageActionsRow
      canRecall={false} pinned={pinned} busy={messageActionsBusy}
      onReply={onReply} onRecall={() => {}} onReact={onReact} onPin={onPin} onUnpin={onUnpin}
    />
  )

  return (
    <div id={`chat-message-${message.id}`}>
    <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 'var(--sp-1)' }}>
      {mine && quickActions}
      <div
        style={{
          maxWidth: '84%',
          border: `var(--bw) solid ${tinted ? 'var(--amber-400)' : 'var(--border)'}`,
          background: tinted ? 'var(--money-tint)' : 'var(--surface-card)',
          borderRadius: 'var(--r-lg)',
          padding: 'var(--sp-4)',
        }}
      >
        <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 'var(--sp-2)' }}>
          <span className="tc-label" style={{ color: tinted ? 'var(--amber-700)' : undefined }}>
            {mine ? `Bạn đăng chi phí phát sinh · lần ${batch.batchNo}` : `Chi phí phát sinh · lần ${batch.batchNo}`}
          </span>
          <Badge tone={badge.tone} icon={badge.icon}>{badge.label}</Badge>
        </div>
        <div className="flex flex-col gap-2">
          {batch.items.map((item, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div className="flex items-center justify-between gap-2">
                <span style={{ fontSize: 'var(--fs-sm)' }}>{item.name}</span>
                <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)' }}>
                  {confirmed && item.actualAmount != null ? `+${formatVnd(item.actualAmount)}` : `+${rangeLabel(item.minAmount, item.maxAmount)}`}
                </span>
              </div>
              {confirmed && (
                <div className="flex items-center gap-2">
                  <Icon name="receipt" size={14} style={{ opacity: 0.55 }} />
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    Khoảng đã duyệt {rangeLabel(item.minAmount, item.maxAmount)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
        {photoItems.length > 0 && (
          <div className="flex gap-2 flex-wrap" style={{ marginTop: 'var(--sp-2)' }}>
            {photoItems.map((item, i) => (
              <img
                key={i}
                src={item.photoUrl!}
                alt={item.name}
                onClick={() => setLightbox({ gallery: 'photo', index: i })}
                style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 'var(--r-sm)', cursor: 'pointer' }}
              />
            ))}
          </div>
        )}
        {receiptItems.length > 0 && (
          <div style={{ marginTop: 'var(--sp-2)' }}>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', display: 'block', marginBottom: 'var(--sp-1)' }}>
              Ảnh hoá đơn
            </span>
            <div className="flex gap-2 flex-wrap">
              {receiptItems.map((item, i) => (
                <img
                  key={i}
                  src={item.receiptPhotoUrl!}
                  alt={item.name}
                  onClick={() => setLightbox({ gallery: 'receipt', index: i })}
                  style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 'var(--r-sm)', cursor: 'pointer' }}
                />
              ))}
            </div>
          </div>
        )}
        <span
          className="tc-num"
          style={{
            display: 'block', fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)',
            color: tinted ? 'var(--amber-700)' : 'var(--text-title)', marginTop: 'var(--sp-3)',
          }}
        >
          {confirmed ? `+${formatVnd(confirmedTotal!)}` : `+${rangeLabel(totalMin, totalMax)}`}
        </span>
        {!confirmed && batch.status !== 'WITHDRAWN' && (
          <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2, marginBottom: 0 }}>
            Khoảng giá — chưa phải số tiền cuối cùng.
          </p>
        )}
        {batch.note && (
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', marginTop: 4, lineHeight: 1.55 }}>{batch.note}</p>
        )}
        {approved && countdownLabel && (
          <div style={{ marginTop: 'var(--sp-3)' }}>
            <Badge tone="warning" icon="clock">{countdownLabel}</Badge>
          </div>
        )}
        {batch.status === 'WITHDRAWN' && batch.withdrawReasonCode && (
          <div style={{ marginTop: 'var(--sp-3)', padding: 'var(--sp-3)', background: 'var(--paper-1)', borderRadius: 'var(--r-md)' }}>
            <span className="tc-label">Lý do thu hồi</span>
            <p style={{ fontSize: 'var(--fs-sm)', margin: 'var(--sp-1) 0 0' }}>{EXTRA_COST_WITHDRAW_REASON_LABEL[batch.withdrawReasonCode]}</p>
            {batch.withdrawReasonNote && (
              <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', margin: 'var(--sp-1) 0 0' }}>{batch.withdrawReasonNote}</p>
            )}
          </div>
        )}
        {pending && !readOnly && (
          <div className="flex gap-2 flex-wrap" style={{ marginTop: 'var(--sp-3)' }}>
            {!mine && (
              <>
                <Button size="sm" icon="check" disabled={busy} onClick={onApprove}>Đồng ý khoảng giá</Button>
                <Button variant="secondary" size="sm" icon="x" disabled={busy} onClick={onReject}>Từ chối</Button>
              </>
            )}
            {mine && (
              /* Ghost mac dinh border trong suot, tren nen money-tint cua the thi nut gan nhu vo
                 hinh - to mau border bang --amber-400 cho khop khung the (cung ly do voi
                 PriceProposalCard.tsx). */
              <Button
                variant="ghost" size="sm" icon="undo-2"
                style={{ borderColor: 'var(--amber-400)' }}
                disabled={busy} onClick={onWithdraw}
              >
                Thu hồi
              </Button>
            )}
          </div>
        )}
        {approved && mine && (
          <div className="flex gap-2 flex-wrap" style={{ marginTop: 'var(--sp-3)' }}>
            <Button size="sm" icon="receipt" disabled={busy} onClick={onOpenConfirmPrice}>Xác nhận giá thực tế</Button>
            <Button
              variant="ghost" size="sm" icon="undo-2" style={{ borderColor: 'var(--amber-400)' }}
              disabled={busy} onClick={onOpenWithdrawReason}
            >
              Huỷ khoản này
            </Button>
          </div>
        )}
        {approved && !mine && (
          <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)', marginBottom: 0 }}>
            Đang chờ Tasker đi mua và xác nhận giá thật.
          </p>
        )}
        <p className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)' }}>
          Gửi {formatChatTime(message.createdAt)}
        </p>
      </div>
      {!mine && quickActions}
    </div>
    <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
      <ReactionsBar reactions={message.reactions} viewerAccountId={viewerAccountId} onToggle={onReact} readOnly={readOnly} />
    </div>
      {lightbox && (
        <ImageLightbox
          images={(lightbox.gallery === 'photo' ? photoItems : receiptItems).map((item, i) => ({
            url: (lightbox.gallery === 'photo' ? item.photoUrl : item.receiptPhotoUrl)!,
            fileName: item.name, mimeType: 'image/jpeg', fileSizeBytes: 0, sortOrder: i,
          }))}
          startIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  )
}

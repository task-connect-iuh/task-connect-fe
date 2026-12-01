import { Button } from '@ds/components/core/Button'
import { Icon } from '@ds/components/core/Icon'
import { formatChatTime } from '../chatFormat.ts'

interface TimeChangeReconfirmCardProps {
  createdAt: string
  // 'time' = Poster doi gio, 'time-set' = Poster chot gio lan dau (gio cu la "thoa thuan"),
  // 'price' = Poster tu choi de xuat gia (2026-11-06, cung 1 nut "Van nhan viec").
  kind?: 'time' | 'time-set' | 'price'
  // Gia chot da dinh dang neu Tasker tiep tuc (chi dung cho kind='price'), null neu khong co ngan sach.
  fallbackPriceLabel?: string | null
  // Ly do THAT SU dang cho Tasker xac nhan (tu don cua Tasker), chi truyen cho tin "can xac nhan" GAN NHAT. Khi co
  // va the dang pendingResponse thi noi dung the theo day thay vi theo kind: ca gio lan gia -> gop 1 the, 1 ly do da
  // het thi khong noi sai. null/undefined (Poster, chua tai don) -> dung kind cua tin.
  reasons?: { time: boolean; price: boolean; timeIsFirstSet: boolean } | null
  newScheduledAtLabel: string | null
  // Con dang cho phan hoi: la tin GAN NHAT khop mau cau nay VA applicationStatus hien tai con
  // la TIME_CHANGED_NEEDS_RECONFIRM (InboxPage.tsx tinh, xem comment tren component).
  pendingResponse: boolean
  // Chi Tasker so huu don nay moi thay nut "Van nhan viec" - Poster xem cung the nhung khong
  // co nut (khong phai nguoi can hanh dong).
  canReconfirm: boolean
  busy: boolean
  onReconfirm: () => void
  actionLabel?: string
  onAction?: () => void
}

/**
 * The rieng cho SYSTEM message "Poster vua doi gio mong muon" (UC07 Tang 3, task con OPEN, don
 * dang PENDING) - nang cap tu SystemMessageRow phang thanh 1 the giong PriceProposalCard/
 * RescheduleProposalCard, co nut "Van nhan viec" ngay trong chat thay vi bat Tasker roi khung
 * chat ve TaskerJobsPage.tsx moi xac nhan duoc. Khac RESCHEDULE_PROPOSAL (2 chieu, chi sau
 * ASSIGNED) - day la 1 chieu, Poster ghi de scheduled_at truc tiep nen khong co proposalStatus
 * rieng tren tin nay; "pendingResponse" duoc InboxPage tinh tu ben ngoai (tin nay co phai tin
 * GAN NHAT khop mau cau VA don co dang can xac nhan hay khong) de tranh hien nut tren 1 the
 * LICH SU da duoc xu ly xong tu 1 lan doi gio truoc do.
 */
export function TimeChangeReconfirmCard({
  createdAt, kind: messageKind = 'time', reasons = null, fallbackPriceLabel = null, newScheduledAtLabel, pendingResponse,
  canReconfirm, busy, onReconfirm, actionLabel, onAction,
}: TimeChangeReconfirmCardProps) {
  const showButton = pendingResponse && canReconfirm
  // Dang cho xac nhan thi theo ly do thuc te cua don; da xu ly xong (lich su) thi theo loai tin goc.
  let kind: 'time' | 'time-set' | 'price' | 'both' = messageKind
  if (pendingResponse && reasons) {
    if (reasons.time && reasons.price) kind = 'both'
    else if (reasons.time) kind = reasons.timeIsFirstSet ? 'time-set' : 'time'
    else if (reasons.price) kind = 'price'
  }
  const isPrice = kind === 'price'
  const timeLabel = kind === 'time-set' || (kind === 'both' && reasons?.timeIsFirstSet) ? 'Thời gian làm việc' : 'Thời gian mới'
  const priceText = <><strong className="tc-num">{fallbackPriceLabel ?? 'theo thoả thuận'}</strong> theo ngân sách đã đăng</>

  return (
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          maxWidth: '84%',
          border: `var(--bw) solid ${pendingResponse ? 'var(--amber-400)' : 'var(--border)'}`,
          background: pendingResponse ? 'var(--money-tint)' : 'var(--surface-card)',
          borderRadius: 'var(--r-lg)',
          padding: 'var(--sp-4)',
          opacity: pendingResponse ? 1 : 0.85,
        }}
      >
        <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
          <Icon name={isPrice ? 'hand-coins' : 'calendar-clock'} size={18} style={{ color: 'var(--teal-700)' }} />
          <span className="tc-label">
            {kind === 'both'
              ? 'Cần bạn xác nhận lại'
              : isPrice ? 'Người đăng đã từ chối đề xuất giá' : kind === 'time-set' ? 'Người đăng đã chốt thời gian' : 'Người đăng vừa đổi thời gian mong muốn'}
          </span>
        </div>
        {kind === 'both' ? (
          <>
            <ul style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55, margin: 0, paddingLeft: 'var(--sp-5)' }}>
              <li>{timeLabel}: <strong className="tc-num">{newScheduledAtLabel ?? 'Chưa xác định'}</strong></li>
              <li>Người đăng đã từ chối đề xuất giá, giá chốt là {priceText}</li>
            </ul>
          </>
        ) : (
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55, margin: 0 }}>
            {isPrice ? (
              <>
                Nếu bạn vẫn nhận việc, giá chốt là {priceText}.
              </>
            ) : (
              <>
                {timeLabel}: <strong className="tc-num">{newScheduledAtLabel ?? 'Chưa xác định'}</strong>.
              </>
            )}
          </p>
        )}
        <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 'var(--sp-3)' }}>
          {showButton && (
            <Button size="sm" icon="check" disabled={busy} onClick={onReconfirm}>
              {busy ? 'Đang xác nhận…' : 'Vẫn nhận việc'}
            </Button>
          )}
          {actionLabel && onAction && (
            <button
              className="tc-link-btn"
              type="button"
              onClick={onAction}
              title={actionLabel}
              aria-label={actionLabel}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                background: 'none', border: 'none', padding: 0, margin: 0, cursor: 'pointer',
                color: 'var(--text-link)', fontSize: 'var(--fs-xs)',
              }}
            >
              <Icon name="list" size={14} />
              {actionLabel}
            </button>
          )}
        </div>
        <p className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)' }}>
          Gửi {formatChatTime(createdAt)}
        </p>
      </div>
    </div>
  )
}

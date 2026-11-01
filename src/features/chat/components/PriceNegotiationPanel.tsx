import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { QuickAmountChips } from '../../../components/QuickAmountChips.tsx'
import { Textarea } from '@ds/components/forms/Textarea'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { ApiError } from '../../../api/client.ts'
import {
  acceptPriceProposal, createPriceProposal, getMessages, rejectPriceProposal, withdrawPriceProposal,
} from '../../../api/chat.ts'
import type { ChatMessageResponse } from '../../../api/chat.ts'
import { getPriceHistory } from '../../../api/tasks.ts'
import type { TaskPriceHistoryEntryResponse } from '../../../api/tasks.ts'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { formatChatTime } from '../chatFormat.ts'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, formatThousandVnd, formatVnd } from '../../../utils/taskForm.ts'

// Trung voi PLATFORM_FEE_RATE cua TaskerJobDetailPage.tsx - CHI de xem truoc so tien, khong
// phai tinh toan escrow that (gia tri that doc tu admin.system_parameters o luong giai ngan).
const PLATFORM_FEE_RATE = 0.08

function feeNet(amount: number) {
  return Math.round(amount * (1 - PLATFORM_FEE_RATE))
}

interface PriceNegotiationPanelProps {
  applicationId: string
  posterName: string | null
  /** Ngan sach Poster ghi luc dang viec - null nghia la "thoa thuan", dung lam gia ung tuyen ban dau khi Tasker chon theo ngan sach luc ung tuyen. */
  taskBudgetAmount: number | null
  /** Luc don ung tuyen duoc tao - dung lam moc thoi gian "Giá ứng tuyển" khi Tasker chon theo ngan sach (khong co tin PRICE_PROPOSAL rieng). */
  applicationCreatedAt: string
  /** Goi lai sau moi lan gia thay doi (de xuat/dong y/tu choi/thu hoi) de trang cha refetch application (vd agreedPriceAmount o sidebar). */
  onChanged: () => void
  /** Bao "Gia ung tuyen ban dau" (StatTile dau tien) len trang cha moi lan tinh lai - the "Ung
   * tuyen cua ban" o TaskerJobDetailPage.tsx dung lai dung gia tri nay cho "Gia ban de nghi",
   * tranh tinh trung lap/lech voi logic initialProposalEntry (yeu cau nguoi dung 2026-10-12). */
  onAppliedPriceChange?: (amount: number | null) => void
}

/** 1 o so lieu trong hang 3 o dau the (Gia ung tuyen / De xuat dang mo / Gia da thong nhat). */
function StatTile({ label, value, hint, active }: { label: string; value: string; hint: string; active?: boolean }) {
  return (
    <div
      style={{
        padding: 'var(--sp-4)', borderRadius: 'var(--r-md)',
        border: `var(--bw) solid ${active ? 'var(--border-brand)' : 'var(--border)'}`,
        background: active ? 'var(--brand-tint)' : 'var(--bg-sunken)',
      }}
    >
      <div className="tc-label" style={{ marginBottom: 4 }}>{label}</div>
      <div className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 'var(--fw-black)' }}>{value}</div>
      <p style={{ margin: 0, marginTop: 4, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{hint}</p>
    </div>
  )
}

interface ProposeDialogProps {
  posterName: string | null
  busy: boolean
  onClose: () => void
  onSubmit: (amount: number, note: string) => void
}

/** Modal "Đề xuất giá" mo tu the thuong luong tren trang chi tiet cong viec cua Tasker - cung quy uoc nhap (nghin dong) voi PriceProposalDialog trong InboxPage.tsx. */
function ProposeDialog({ posterName, busy, onClose, onSubmit }: ProposeDialogProps) {
  useLockBodyScroll(true)
  const [amountThousand, setAmountThousand] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = () => {
    const value = Number(amountThousand)
    if (!amountThousand.trim() || Number.isNaN(value) || value < BUDGET_MIN_THOUSAND || value > BUDGET_MAX_THOUSAND) {
      setError(`Mức giá phải từ ${(BUDGET_MIN_THOUSAND * 1000).toLocaleString('vi-VN')} đ đến ${(BUDGET_MAX_THOUSAND * 1000).toLocaleString('vi-VN')} đ.`)
      return
    }
    onSubmit(value * 1000, note.trim())
  }

  return (
    <DialogViewport>
      <Dialog title="Đề xuất giá" subtitle={`Đề xuất này hiện ngay cho ${posterName ?? 'người đăng'} và vào lịch sử giá của việc`} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <Field label="Mức bạn đề nghị" required error={error} hint={amountThousand ? formatThousandVnd(amountThousand) : undefined}>
            <Input
              numeric inputMode="numeric" suffix="nghìn đ"
              value={amountThousand}
              onChange={(e) => { setAmountThousand(e.target.value.replace(/\D/g, '')); setError('') }}
              disabled={busy}
              error={!!error}
            />
            <QuickAmountChips value={amountThousand} onChange={setAmountThousand} disabled={busy} />
          </Field>
          <Field label="Lời nhắn" hint="Giải thích lý do mức giá này, người đăng sẽ thấy ngay.">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
          </Field>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button>
            <Button icon="hand-coins" onClick={handleSubmit} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi đề xuất'}</Button>
          </div>
        </div>
      </Dialog>
    </DialogViewport>
  )
}

/** So dong toi da hien cung luc truoc khi phai cuon (yeu cau nguoi dung 2026-10-12) - uoc luong
 * tu chieu cao 1 HistoryRowShell (icon 28px + padding doc var(--sp-2)=8px moi phia). */
const HISTORY_VISIBLE_ROWS = 5
const HISTORY_ROW_HEIGHT_PX = 44

/** Khung trinh bay dung chung cho moi dong trong "Lich su gia" - KHONG tu suy tag tu isInitial
 * nua (xem HistoryRow va nhanh "ung tuyen theo ngan sach" o PriceNegotiationPanel), chi nhan san
 * nhan/so tien/tag/gio de ve. */
function HistoryRowShell({ icon, label, amount, statusNode, timeLabel, highlighted }: {
  icon: 'send' | 'user'
  label: string
  amount: number | null
  statusNode: ReactNode
  timeLabel: string
  highlighted: boolean
}) {
  return (
    <div className="flex items-center gap-3" style={{ padding: 'var(--sp-2) 0' }}>
      <span style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
        borderRadius: '50%', background: highlighted ? 'var(--teal-50)' : 'var(--bg-sunken)',
        color: highlighted ? 'var(--brand)' : 'var(--text-muted)', flexShrink: 0,
      }}
      >
        <Icon name={icon} size={14} />
      </span>
      <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>{label}</span>
      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>
        {amount != null ? formatVnd(amount) : 'Thoả thuận'}
      </span>
      {statusNode}
      <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', minWidth: 70, textAlign: 'right' }}>
        {timeLabel}
      </span>
    </div>
  )
}

/** Tag trang thai dong y/tu choi/cho tra loi cua 1 de xuat - dung chung cho moi dong "de xuat"
 * trong lich su, KE CA dong dau tien khi no la 1 PRICE_PROPOSAL that su (Tasker chon "De nghi
 * mot muc khac" luc ung tuyen, xem initialProposalEntry o PriceNegotiationPanel): yeu cau nguoi
 * dung 2026-10-12 - dong nay phai hien dung tag "Nguoi dang dong y"/"tu choi"/"Cho nguoi dang"
 * nhu moi de xuat khac, KHONG con tag tinh "Giá ứng tuyển" rieng nua. */
function proposalStatusBadge(entry: TaskPriceHistoryEntryResponse, mine: boolean, posterName: string | null): ReactNode {
  if (entry.status === 'ACCEPTED') {
    // Nguoi dong y luon khac nguoi de xuat (backend dam bao, xem Javadoc
    // TaskPriceNegotiationService.acceptPriceProposal()) - "mine" la nguoi de xuat nen nguoi
    // dong y luon la phia con lai.
    const accepterLabel = mine ? (entry.acceptedByName ?? posterName ?? 'Người đăng') : 'Bạn'
    return <Badge tone="success">{`${accepterLabel} đồng ý ${entry.acceptedAt ? formatChatTime(entry.acceptedAt) : ''}`}</Badge>
  }
  if (entry.status === 'WITHDRAWN') {
    // Chi chinh nguoi tao de xuat moi duoc Thu hoi (backend chan, xem ChatService.
    // withdrawPriceProposal()) - "mine" la nguoi tao nen nguoi thu hoi luon la chinh no.
    return <Badge tone="neutral">{`${mine ? 'Bạn' : (posterName ?? 'Người đăng')} đã thu hồi ${formatChatTime(entry.createdAt)}`}</Badge>
  }
  if (entry.status === 'REJECTED') {
    // tone="danger" (do, yeu cau nguoi dung) - rieng REJECTED, khac WITHDRAWN (neutral/xam) vi
    // REJECTED la bi DOI PHUONG tu choi, con WITHDRAWN la chinh minh chu dong thu hoi.
    return <Badge tone="danger">{`${mine ? 'Người đăng' : 'Bạn'} từ chối ${formatChatTime(entry.createdAt)}`}</Badge>
  }
  return <Badge tone="warning">{mine ? 'Chờ người đăng' : 'Chờ bạn trả lời'}</Badge>
}

/** 1 dong trong "Lich su gia" ung voi 1 TaskPriceHistoryEntryResponse that su (de xuat thuong
 * luong, hoac de xuat gia gui ngay luc ung tuyen - xem initialLabel). */
function HistoryRow({ entry, mine, posterName, initialLabel }: {
  entry: TaskPriceHistoryEntryResponse
  mine: boolean
  posterName: string | null
  /** True khi day la de xuat Tasker gui NGAY LUC UNG TUYEN (chon "De nghi mot muc khac" o form
   * ung tuyen, xem apply() trong TaskApplicationService.java) - chi doi nhan hien thi thanh "Bạn
   * ứng tuyển" thay vi "Bạn đề xuất", tag trang thai van dung proposalStatusBadge nhu moi de xuat
   * khac. */
  initialLabel?: boolean
}) {
  const label = initialLabel ? 'Bạn ứng tuyển' : mine ? 'Bạn đề xuất' : `${posterName ?? 'Người đăng'} đề xuất`
  return (
    <HistoryRowShell
      icon={mine ? 'send' : 'user'}
      label={label}
      amount={entry.amount}
      statusNode={proposalStatusBadge(entry, mine, posterName)}
      timeLabel={formatChatTime(entry.createdAt)}
      highlighted={mine}
    />
  )
}

/**
 * The "Thuong luong gia" tren trang chi tiet cong viec cua Tasker (UC16 muc 3) - nhung lai tu
 * du lieu san co qua 2 API: GET price-history (TaskPriceHistoryEntryResponse, giau thong tin
 * hien thi: nguoi tao, nguoi dong y, thoi diem) va GET messages (ChatMessageResponse, mang
 * messageId that su dung de goi accept/reject/withdraw - 2 id nay KHAC NHAU o backend, noi qua
 * refPriceHistoryId). Khong them API/bang moi - tai su dung dung co che chat hien co, chi doi
 * cach trinh bay rieng cho trang nay theo mau nguoi dung gui 2026-10-06.
 */
export function PriceNegotiationPanel({
  applicationId, posterName, taskBudgetAmount, applicationCreatedAt, onChanged, onAppliedPriceChange,
}: PriceNegotiationPanelProps) {
  const viewerAccountId = useAuthStore((state) => state.session?.account.id) ?? ''
  const [entries, setEntries] = useState<TaskPriceHistoryEntryResponse[] | null>(null)
  const [messages, setMessages] = useState<ChatMessageResponse[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [proposeOpen, setProposeOpen] = useState(false)
  const historyScrollRef = useRef<HTMLDivElement | null>(null)

  const load = () => {
    Promise.all([getPriceHistory(applicationId), getMessages(applicationId)])
      .then(([historyEntries, chatMessages]) => {
        setEntries([...historyEntries].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
        setMessages(chatMessages)
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được dữ liệu thương lượng giá.'))
  }

  useEffect(() => {
    setEntries(null)
    setMessages(null)
    setError('')
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId])

  // Danh sach ve theo thu tu cu -> moi (xem load() o tren), muc "5 dong moi nhat" (yeu cau nguoi
  // dung 2026-10-12) nghia la dong khung cuon xuong day moi lan du lieu doi - cac dong cu hon
  // nam phia tren, cuon len moi xem duoc.
  useEffect(() => {
    const el = historyScrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [entries])

  // Tinh lai va bao "Gia ung tuyen ban dau" len trang cha moi khi entries doi - dat TRUOC early
  // return ben duoi (entries co the con null luc dang tai) de khong vi pham Rules of Hooks. Lap
  // lai dung dieu kien initialProposalEntry (duoi day) o pham vi nho hon vi hook nay phai goi
  // duoc ngay ca khi entries chua tai xong.
  useEffect(() => {
    if (entries == null) return
    const initial = entries.length > 0
      && entries[0].createdByAccountId === viewerAccountId
      && Math.abs(new Date(entries[0].createdAt).getTime() - new Date(applicationCreatedAt).getTime()) <= 5000
      ? entries[0]
      : null
    onAppliedPriceChange?.(initial ? initial.amount : taskBudgetAmount)
  }, [entries, viewerAccountId, applicationCreatedAt, taskBudgetAmount, onAppliedPriceChange])

  if (error) return <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert>
  if (entries == null || messages == null) {
    return <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
  }

  // Tin PRICE_PROPOSAL dau tien trong toan bo lich su, neu do CHINH Tasker (nguoi xem trang
  // nay) gui, la gia ung tuyen ban dau ("De nghi mot muc khac" luc ung tuyen) - KHONG tinh la 1
  // luot thuong luong (xem Javadoc TaskPriceNegotiationService.proposePrice(): day la lan dau
  // tien co noi dung trong kenh). Neu entries[0] do Poster gui (vd nhan tin truoc khi Tasker
  // ung tuyen chinh thuc) thi khong khop dieu kien nay, roi ve dung ngan sach cong viec.
  // QUAN TRONG: backend khong co cot phan biet "tao luc apply()" voi "tao do thuong luong sau
  // nay" - ca 2 deu di qua cung TaskPriceNegotiationService.proposePrice(). Entry luc apply()
  // duoc tao CUNG transaction, NGAY SAU KHI TaskApplication duoc luu (xem TaskApplicationService.
  // apply()), nen createdAt cua no luon >= applicationCreatedAt va lech khong qua vai chuc ms.
  // Mot de xuat thuong luong that su do Tasker gui sau nay (vd khi ung tuyen theo ngan sach,
  // khong co entry nao luc apply) la 1 request rieng, cach applicationCreatedAt it nhat vai
  // giay - dung nguong 5s de phan biet, tranh hieu nham no la gia ung tuyen ban dau.
  const INITIAL_ENTRY_WINDOW_MS = 5000
  const initialProposalEntry = entries.length > 0
    && entries[0].createdByAccountId === viewerAccountId
    && Math.abs(new Date(entries[0].createdAt).getTime() - new Date(applicationCreatedAt).getTime()) <= INITIAL_ENTRY_WINDOW_MS
    ? entries[0]
    : null
  // negotiationEntries (bo dong dau tien neu la initialProposalEntry) CHI dung de ve "Lich su
  // gia" (tranh ve trung dong dau) va chon chu "chua co de xuat" vs "chua co de xuat dang mo".
  // openEntry/agreedEntry phai quet TREN TOAN BO entries, KE CA initialProposalEntry: gia de
  // nghi luc ung tuyen van la 1 de xuat dang cho nguoi dang tra loi (Dong y/Tu choi), khong
  // phai la "da chot" mac dinh - nguoi dung 2026-10-12 xac nhan no PHAI hien o "De xuat dang
  // mo", khong duoc bao "Chua co de xuat gia nao".
  const negotiationEntries = initialProposalEntry ? entries.slice(1) : entries
  const openEntry = entries.find((e) => e.status === 'PROPOSED') ?? null
  const agreedEntry = [...entries].reverse().find((e) => e.status === 'ACCEPTED') ?? null
  // Dong cuoi cung trong entries khi khong co openEntry/agreedEntry CHAC CHAN la REJECTED hoac
  // WITHDRAWN (PROPOSED da bi openEntry bat, ACCEPTED da bi agreedEntry bat o tren) - dung de ve
  // the "ket qua gan nhat" (nguoi dung 2026-10-12 yeu cau thay EmptyState chung chung bang the
  // neu ro ai tu choi/thu hoi va so tien bao nhieu).
  const lastEntry = entries.length > 0 ? entries[entries.length - 1] : null
  const lastResolvedEntry = lastEntry && (lastEntry.status === 'REJECTED' || lastEntry.status === 'WITHDRAWN')
    ? lastEntry
    : null
  const lastResolvedEntryMine = lastResolvedEntry ? lastResolvedEntry.createdByAccountId === viewerAccountId : false

  const appliedPriceAmount = initialProposalEntry ? initialProposalEntry.amount : taskBudgetAmount
  const appliedPriceAt = initialProposalEntry ? initialProposalEntry.createdAt : applicationCreatedAt
  const currentApplicablePrice = agreedEntry?.amount ?? appliedPriceAmount

  const messageIdByHistoryId = new Map(
    messages
      .filter((m) => m.messageType === 'PRICE_PROPOSAL' && m.refPriceHistoryId)
      .map((m) => [m.refPriceHistoryId as string, m.id]),
  )
  const openEntryMessageId = openEntry ? messageIdByHistoryId.get(openEntry.id) : undefined
  const openEntryMine = openEntry ? openEntry.createdByAccountId === viewerAccountId : false

  const runAction = (action: Promise<unknown>, successMsg: string) => {
    setBusy(true)
    action
      .then(() => { useToastStore.getState().pushToast('success', successMsg); load(); onChanged() })
      .catch((e) => useToastStore.getState().pushToast('danger', e instanceof ApiError ? e.message : 'Thao tác thất bại, thử lại sau.'))
      .finally(() => setBusy(false))
  }

  // Goi khi bam Dong y/Tu choi/Thu hoi tren de xuat dang mo - can messageId tra tu getMessages()
  // (khac priceHistoryId), xem Javadoc o Map messageIdByHistoryId ben tren. Thieu do la loi du
  // lieu that su (2 API lech nhau), bao loi ro thay vi im lang khong lam gi.
  const runOpenEntryAction = (action: (messageId: string) => Promise<unknown>, successMsg: string) => {
    if (!openEntryMessageId) {
      useToastStore.getState().pushToast('danger', 'Không tìm được đề xuất này, tải lại trang và thử lại.')
      return
    }
    runAction(action(openEntryMessageId), successMsg)
  }

  // agreedEntry.id === lastEntry?.id (them 2026-10-12, dong bo voi dieu kien the "Ban dong y" o
  // duoi): chi gan nhan "Da thong nhat gia" khi lan dong y do la su kien GAN NHAT, tranh pill noi
  // "da thong nhat" trong khi the thong bao chinh ben duoi dang hien ket qua Tu choi/Thu hoi moi hon.
  const headerBadge = openEntry
    ? { tone: 'info' as const, label: 'Đang thương lượng' }
    : agreedEntry && agreedEntry.id === lastEntry?.id
      ? { tone: 'success' as const, label: 'Đã thống nhất giá' }
      : { tone: 'neutral' as const, label: negotiationEntries.length > 0 ? 'Chưa có đề xuất nào đang mở' : 'Chưa có đề xuất giá' }

  return (
    <Card padding="var(--sp-5)" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="tc-label" style={{ marginBottom: 2 }}>Thương lượng giá</div>
          <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0 }}>Với {posterName ?? 'người đăng'}</h2>
        </div>
        <Badge tone={headerBadge.tone}>{headerBadge.label}</Badge>
      </div>

      <div className="tc-cols-3" style={{ gap: 'var(--sp-3)' }}>
        <StatTile
          label="Giá ứng tuyển ban đầu"
          value={appliedPriceAmount != null ? formatVnd(appliedPriceAmount) : 'Thoả thuận'}
          hint={`Gửi lúc ${formatChatTime(appliedPriceAt)} · không sửa được`}
        />
        <StatTile
          label="Đề xuất đang mở"
          value={openEntry ? formatVnd(openEntry.amount) : 'Không có'}
          hint={openEntry
            ? (openEntryMine ? 'Của bạn · chờ người đăng' : 'Của người đăng · chờ bạn')
            : 'Không bên nào đang chờ trả lời'}
          active={!!openEntry}
        />
        <StatTile
          label="Giá đã thống nhất"
          value={agreedEntry ? formatVnd(agreedEntry.amount) : 'Chưa có'}
          hint={agreedEntry
            ? `Bạn nhận ${formatVnd(feeNet(agreedEntry.amount))} sau phí 8%`
            : currentApplicablePrice != null
              ? `Nếu được chọn: chốt ${formatVnd(currentApplicablePrice)}, bạn nhận ${formatVnd(feeNet(currentApplicablePrice))}`
              : 'Giá sẽ chốt qua thương lượng trực tiếp'}
          active={!!agreedEntry}
        />
      </div>

      {openEntry && openEntryMine && (
        <Card tone="sunken" padding="var(--sp-4)">
          <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
            <Icon name="clock" size={18} />
            <strong>Đề xuất {formatVnd(openEntry.amount)} của bạn đang chờ {posterName ?? 'người đăng'}</strong>
          </div>
          <p style={{ margin: 0, marginBottom: 'var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            Đề xuất đã gửi không sửa được, bạn chỉ có thể thu hồi. Trong lúc chờ, người đăng vẫn có thể chọn bạn với giá ứng tuyển
            {appliedPriceAmount != null ? ` ${formatVnd(appliedPriceAmount)}` : ' hiện tại'}.
          </p>
          <Button
            variant="secondary" size="sm" icon="undo-2" disabled={busy}
            onClick={() => runOpenEntryAction((id) => withdrawPriceProposal(applicationId, id), 'Đã thu hồi đề xuất.')}
          >
            Thu hồi đề xuất
          </Button>
        </Card>
      )}

      {openEntry && !openEntryMine && (
        <Card tone="money" padding="var(--sp-4)">
          <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
            <Icon name="hand-coins" size={18} />
            <strong>{posterName ?? 'Người đăng'} đề xuất {formatVnd(openEntry.amount)} cho bạn</strong>
          </div>
          {openEntry.note && (
            <p style={{ margin: 0, marginBottom: 'var(--sp-2)', fontSize: 'var(--fs-sm)', fontStyle: 'italic' }}>
              {posterName ?? 'Người đăng'} nhắn: &ldquo;{openEntry.note}&rdquo;
            </p>
          )}
          <p style={{ margin: 0, marginBottom: 'var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            Nếu đồng ý, bạn nhận {formatVnd(feeNet(openEntry.amount))} sau phí 8% khi được chọn.
            {currentApplicablePrice != null && ` Nếu từ chối, giá ${formatVnd(currentApplicablePrice)} giữ nguyên.`}
          </p>
          <div className="flex gap-2 flex-wrap">
            <Button
              size="sm" icon="check" disabled={busy}
              onClick={() => runOpenEntryAction((id) => acceptPriceProposal(applicationId, id), `Đã đồng ý ${formatVnd(openEntry.amount)}.`)}
            >
              Đồng ý {formatVnd(openEntry.amount)}
            </Button>
            <Button
              variant="secondary" size="sm" icon="x" disabled={busy}
              onClick={() => runOpenEntryAction((id) => rejectPriceProposal(applicationId, id), 'Đã từ chối đề xuất.')}
            >
              Từ chối
            </Button>
          </div>
        </Card>
      )}

      {!openEntry && agreedEntry && agreedEntry.id === lastEntry?.id && (
        // tone="brand" (xanh teal) thay vi "money" (amber) - amber theo quy uoc DS chi danh
        // cho escrow/giai ngan/vi (xem CLAUDE.md guardrail 5), "da thong nhat" la trang thai
        // thanh cong cua thuong luong nen dung mau brand, khop voi vien StatTile "Gia da thong
        // nhat" o tren (yeu cau nguoi dung 2026-10-12).
        // DIEU KIEN agreedEntry.id === lastEntry?.id (them 2026-10-12, yeu cau nguoi dung): chi
        // hien the nay khi lan dong y do CHINH LA su kien gan nhat - tranh truong hop da dong y
        // tu 1 vong thuong luong CU, roi vong SAU do gui them de xuat moi va bi Tu choi/Thu hoi,
        // the nay van cu hien "Ban dong y" gay hieu lam la van dang hieu luc nhu vay (nguoi dung
        // bao cao). Gia da thong nhat (agreedEntry) VAN la can cu tinh currentApplicablePrice/
        // StatTile "Gia da thong nhat" ben tren, chi rieng the thong bao chinh nay doi uu tien.
        <Card tone="brand" padding="var(--sp-4)">
          <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
            <Icon name="badge-check" size={18} />
            <strong>
              {agreedEntry.acceptedByAccountId === viewerAccountId ? 'Bạn' : agreedEntry.acceptedByName ?? posterName ?? 'Người đăng'} đồng ý {formatVnd(agreedEntry.amount)}
            </strong>
          </div>
          <p style={{ margin: 0, marginBottom: 'var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            Hai bên đã thống nhất {formatVnd(agreedEntry.amount)}. Đây là giá chốt nếu người đăng chọn bạn: bạn nhận{' '}
            {formatVnd(feeNet(agreedEntry.amount))} sau phí 8%. Nếu gửi đề xuất mới, giá này vẫn giữ nguyên cho đến khi có đề xuất mới được đồng ý.
          </p>
          <Button variant="secondary" size="sm" icon="repeat" disabled={busy} onClick={() => setProposeOpen(true)}>Đề xuất giá</Button>
        </Card>
      )}

      {!openEntry && lastResolvedEntry && (
        // The "ket qua gan nhat" khi de xuat vua roi bi Tu choi/Thu hoi (yeu cau nguoi dung
        // 2026-10-12, thay cho EmptyState chung chung truoc day) - tone="sunken" (nen xam, yeu
        // cau nguoi dung) vi day la 1 ket qua khong chot duoc, khac tone="brand" cua the dong y
        // o tren.
        <Card tone="sunken" padding="var(--sp-4)">
          <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
            <Icon name={lastResolvedEntry.status === 'WITHDRAWN' ? 'undo-2' : 'x'} size={18} />
            <strong>
              {lastResolvedEntry.status === 'WITHDRAWN'
                ? `${lastResolvedEntryMine ? 'Bạn' : posterName ?? 'Người đăng'} đã thu hồi đề xuất ${formatVnd(lastResolvedEntry.amount)}`
                : `${lastResolvedEntryMine ? posterName ?? 'Người đăng' : 'Bạn'} từ chối ${formatVnd(lastResolvedEntry.amount)}`}
            </strong>
          </div>
          <p style={{ margin: 0, marginBottom: 'var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            {lastResolvedEntry.status === 'WITHDRAWN' && (
              <>{lastResolvedEntryMine ? posterName ?? 'Người đăng' : 'Bạn'} thấy đề xuất đó là &ldquo;đã thu hồi&rdquo;. </>
            )}
            Giá {currentApplicablePrice != null ? formatVnd(currentApplicablePrice) : 'hiện tại'} vẫn giữ nguyên
            {lastResolvedEntry.status === 'REJECTED' && lastResolvedEntryMine ? ' và bạn vẫn là ứng viên' : ''}.
            Hiện không có đề xuất nào đang mở, nên bạn hoặc {posterName ?? 'người đăng'} có thể gửi đề xuất mới.
          </p>
          <Button variant="secondary" size="sm" icon="repeat" disabled={busy} onClick={() => setProposeOpen(true)}>Đề xuất giá</Button>
        </Card>
      )}

      {!openEntry && !lastEntry && (
        <EmptyState
          icon="hand-coins"
          title="Chưa có đề xuất giá nào"
          action={<Button icon="repeat" disabled={busy} onClick={() => setProposeOpen(true)}>Đề xuất giá</Button>}
        >
          {posterName ?? 'Người đăng'} có thể chọn bạn với giá ứng tuyển
          {appliedPriceAmount != null ? ` ${formatVnd(appliedPriceAmount)}` : ' hiện tại'}, hoặc gửi đề xuất giá khác cho riêng bạn.
          Bạn cũng có thể đề xuất giá của mình; {posterName ?? 'người đăng'} sẽ đồng ý hoặc từ chối.
        </EmptyState>
      )}

      <div className="flex flex-col" style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', paddingTop: 'var(--sp-3)' }}>
        <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Lịch sử giá</div>
        <div
          ref={historyScrollRef}
          className="flex flex-col"
          style={{ maxHeight: HISTORY_VISIBLE_ROWS * HISTORY_ROW_HEIGHT_PX, overflowY: 'auto', paddingRight: 'var(--sp-1)' }}
        >
          {initialProposalEntry
            ? <HistoryRow entry={initialProposalEntry} mine initialLabel posterName={posterName} />
            : (
              <HistoryRowShell
                icon="send"
                label="Bạn ứng tuyển"
                amount={taskBudgetAmount}
                statusNode={<Badge tone="neutral">{taskBudgetAmount != null ? 'Theo ngân sách ban đầu' : 'Thoả thuận'}</Badge>}
                timeLabel={formatChatTime(applicationCreatedAt)}
                highlighted
              />
            )}
          {negotiationEntries.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} mine={entry.createdByAccountId === viewerAccountId} posterName={posterName} />
          ))}
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
        Mỗi lúc chỉ có một đề xuất giá đang mở. Đề xuất phải được đồng ý, từ chối hoặc thu hồi thì bên nào mới gửi được đề xuất mới.
        Đề xuất bị từ chối hay thu hồi không làm thay đổi giá đang áp dụng.
      </p>

      {proposeOpen && (
        <ProposeDialog
          posterName={posterName}
          busy={busy}
          onClose={() => setProposeOpen(false)}
          onSubmit={(amount, note) => {
            setProposeOpen(false)
            runAction(createPriceProposal(applicationId, amount, note || undefined), 'Đã gửi đề xuất giá.')
          }}
        />
      )}
    </Card>
  )
}

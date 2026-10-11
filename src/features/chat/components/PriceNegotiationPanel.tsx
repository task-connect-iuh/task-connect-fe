import { useEffect, useState } from 'react'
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
}

/** 1 o so lieu trong hang 3 o dau the (Gia ung tuyen / De xuat dang mo / Gia da thong nhat). */
function StatTile({ label, value, hint, active }: { label: string; value: string; hint: string; active?: boolean }) {
  return (
    <div
      style={{
        padding: 'var(--sp-4)', borderRadius: 'var(--r-md)',
        border: `var(--bw) solid ${active ? 'var(--amber-400)' : 'var(--border)'}`,
        background: active ? 'var(--money-tint)' : 'var(--bg-sunken)',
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

/** 1 dong trong "Lich su gia" - the hien 1 de xuat (hoac chinh gia ung tuyen ban dau) va trang thai hien tai cua no. */
function HistoryRow({ entry, isInitial, mine, posterName }: {
  entry: TaskPriceHistoryEntryResponse
  isInitial: boolean
  mine: boolean
  posterName: string | null
}) {
  const label = isInitial ? 'Bạn ứng tuyển' : mine ? 'Bạn đề xuất' : `${posterName ?? 'Người đăng'} đề xuất`
  let statusNode: ReactNode
  if (isInitial) {
    statusNode = <Badge tone="neutral">Giá ứng tuyển</Badge>
  } else if (entry.status === 'ACCEPTED') {
    // Nguoi dong y luon khac nguoi de xuat (backend dam bao, xem Javadoc
    // TaskPriceNegotiationService.acceptPriceProposal()) - "mine" la nguoi de xuat nen nguoi
    // dong y luon la phia con lai.
    const accepterLabel = mine ? (entry.acceptedByName ?? posterName ?? 'Người đăng') : 'Bạn'
    statusNode = <Badge tone="success">{`${accepterLabel} đồng ý ${entry.acceptedAt ? formatChatTime(entry.acceptedAt) : ''}`}</Badge>
  } else if (entry.status === 'REJECTED') {
    statusNode = <Badge tone="neutral">{`${mine ? 'Người đăng' : 'Bạn'} từ chối ${formatChatTime(entry.createdAt)}`}</Badge>
  } else {
    statusNode = <Badge tone="warning">{mine ? 'Chờ người đăng' : 'Chờ bạn trả lời'}</Badge>
  }

  return (
    <div className="flex items-center gap-3" style={{ padding: 'var(--sp-2) 0' }}>
      <span style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
        borderRadius: '50%', background: mine || isInitial ? 'var(--teal-50)' : 'var(--bg-sunken)',
        color: mine || isInitial ? 'var(--brand)' : 'var(--text-muted)', flexShrink: 0,
      }}
      >
        <Icon name={mine || isInitial ? 'send' : 'user'} size={14} />
      </span>
      <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>{label}</span>
      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>{formatVnd(entry.amount)}</span>
      {statusNode}
      <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', minWidth: 70, textAlign: 'right' }}>
        {formatChatTime(entry.createdAt)}
      </span>
    </div>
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
export function PriceNegotiationPanel({ applicationId, posterName, taskBudgetAmount, applicationCreatedAt, onChanged }: PriceNegotiationPanelProps) {
  const viewerAccountId = useAuthStore((state) => state.session?.account.id) ?? ''
  const [entries, setEntries] = useState<TaskPriceHistoryEntryResponse[] | null>(null)
  const [messages, setMessages] = useState<ChatMessageResponse[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [proposeOpen, setProposeOpen] = useState(false)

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

  if (error) return <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert>
  if (entries == null || messages == null) {
    return <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
  }

  // Tin PRICE_PROPOSAL dau tien trong toan bo lich su, neu do CHINH Tasker (nguoi xem trang
  // nay) gui, la gia ung tuyen ban dau ("De nghi mot muc khac" luc ung tuyen) - KHONG tinh la 1
  // luot thuong luong (xem Javadoc TaskPriceNegotiationService.proposePrice(): day la lan dau
  // tien co noi dung trong kenh). Neu entries[0] do Poster gui (vd nhan tin truoc khi Tasker
  // ung tuyen chinh thuc) thi khong khop dieu kien nay, roi ve dung ngan sach cong viec.
  const initialEntry = entries.length > 0 && entries[0].createdByAccountId === viewerAccountId ? entries[0] : null
  const negotiationEntries = initialEntry ? entries.slice(1) : entries
  const openEntry = negotiationEntries.find((e) => e.status === 'PROPOSED') ?? null
  const agreedEntry = [...negotiationEntries].reverse().find((e) => e.status === 'ACCEPTED') ?? null

  const appliedPriceAmount = initialEntry ? initialEntry.amount : taskBudgetAmount
  const appliedPriceAt = initialEntry ? initialEntry.createdAt : applicationCreatedAt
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

  const headerBadge = openEntry
    ? { tone: 'info' as const, label: 'Đang thương lượng' }
    : agreedEntry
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

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--sp-3)' }}>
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
        <Card tone="plain" padding="var(--sp-4)">
          <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
            <Icon name="clock" size={18} />
            <strong>Đề xuất {formatVnd(openEntry.amount)} của bạn đang chờ {posterName ?? 'người đăng'}</strong>
          </div>
          <p style={{ margin: 0, marginBottom: 'var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            Đề xuất đã gửi không sửa được, bạn chỉ có thể thu hồi. Trong lúc chờ, người đăng vẫn có thể chọn bạn với giá ứng tuyển
            {appliedPriceAmount != null ? ` ${formatVnd(appliedPriceAmount)}` : ' hiện tại'}.
          </p>
          <Button
            variant="ghost" size="sm" icon="undo-2" disabled={busy}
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

      {!openEntry && agreedEntry && (
        <Card tone="money" padding="var(--sp-4)">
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

      {!openEntry && !agreedEntry && (
        <EmptyState
          icon="hand-coins"
          // negotiationEntries khac rong o day nghia la toan bo da REJECTED (khong con PROPOSED
          // lan ACCEPTED) - doi tieu de de khong noi "chua co de xuat nao" khi thuc ra da co,
          // chi la khong con cai nao dang mo.
          title={negotiationEntries.length > 0 ? 'Chưa có đề xuất giá nào đang mở' : 'Chưa có đề xuất giá nào'}
          action={<Button icon="repeat" disabled={busy} onClick={() => setProposeOpen(true)}>Đề xuất giá</Button>}
        >
          {posterName ?? 'Người đăng'} có thể chọn bạn với giá ứng tuyển
          {appliedPriceAmount != null ? ` ${formatVnd(appliedPriceAmount)}` : ' hiện tại'}, hoặc gửi đề xuất giá khác cho riêng bạn.
          Bạn cũng có thể đề xuất giá của mình; {posterName ?? 'người đăng'} sẽ đồng ý hoặc từ chối.
        </EmptyState>
      )}

      <div className="flex flex-col" style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', paddingTop: 'var(--sp-3)' }}>
        <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Lịch sử giá</div>
        {initialEntry && <HistoryRow entry={initialEntry} isInitial mine posterName={posterName} />}
        {negotiationEntries.map((entry) => (
          <HistoryRow key={entry.id} entry={entry} isInitial={false} mine={entry.createdByAccountId === viewerAccountId} posterName={posterName} />
        ))}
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

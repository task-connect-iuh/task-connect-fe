import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { IconButton } from '@ds/components/core/IconButton'
import { Input } from '@ds/components/forms/Input'
import { Textarea } from '@ds/components/forms/Textarea'
import { AppShell } from '../../../components/AppShell.tsx'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { ApiError } from '../../../api/client.ts'
import {
  acceptComplaintProposal,
  createComplaintAttachmentUploadUrl,
  findRefundObligation,
  listComplaintMessages,
  listComplaintsAsPoster,
  listComplaintsAsTasker,
  rejectComplaintProposal,
  requestArbitration,
  requestRefundCheckoutLink,
  sendComplaintMessage,
  sendComplaintProposal,
  updateComplaintRefundBankAccount,
  uploadComplaintAttachment,
  withdrawComplaint,
} from '../../../api/complaint.ts'
import type { ComplaintMessageSummary, ComplaintOutcome, ComplaintSummary, RefundObligationSummary } from '../../../api/complaint.ts'
import { getBankAccountsForRefund } from '../../../api/payment.ts'
import type { BankAccountSummary } from '../../../api/payment.ts'
import { getPublicProfile } from '../../../api/users.ts'
import type { PublicProfileResponse } from '../../../api/users.ts'
import {
  confirmRework,
  getMyApplications,
  getTask,
  getTaskApplicants,
  rejectRework,
  resolveBookingRedirect,
  submitRework,
} from '../../../api/tasks.ts'
import type { BookingStatus, PaymentMethod } from '../../../api/tasks.ts'
import { formatChatTime, formatVnd } from '../../../features/chat/chatFormat.ts'
import { bankNameByBin } from '../../../api/payment.ts'
import { SystemMessageRow } from '../../../features/chat/components/SystemMessageRow.tsx'
import {
  COMPLAINT_OUTCOME_LABEL,
  COMPLAINT_REASON_LABEL,
  COMPLAINT_STATUS_LABEL,
  COMPLAINT_STATUS_TONE,
  formatDateInputToVn,
  splitRefundShare,
} from '../../../features/complaint/complaintFormat.ts'
import { ComplaintClosedSummaryCard } from '../../../features/complaint/components/ComplaintClosedSummaryCard.tsx'
import { ComplaintStepIndicator } from '../../../features/complaint/components/ComplaintStepIndicator.tsx'
import { ProposalReviewPanel } from '../../../features/complaint/components/ProposalReviewPanel.tsx'
import { RefundObligationCard } from '../../../features/complaint/components/RefundObligationCard.tsx'
import { ReworkItemRow } from '../../../features/complaint/components/ReworkItemRow.tsx'
import { EvidenceUploader } from '../../../features/complaint/components/EvidenceUploader.tsx'
import type { EvidenceFile } from '../../../features/complaint/components/EvidenceUploader.tsx'
import { useComplaintSocket } from '../../../features/complaint/useComplaintSocket.ts'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'

const PROPOSE_OUTCOMES: ComplaintOutcome[] = ['PARTIAL_REFUND', 'FULL_REFUND', 'REDO_NO_REFUND']
const PERCENT_QUICK_PICKS = [25, 50, 75, 100]
const PROPOSAL_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Đang chờ',
  ACCEPTED: 'Đã chấp thuận',
  REJECTED: 'Đã từ chối',
  SUPERSEDED: 'Đã thay thế',
}

function phaseIndexFor(status: ComplaintSummary['status']): number {
  if (status === 'NEGOTIATING') return 1
  if (status === 'ARBITRATION') return 2
  return 3
}

function formatShortDateTime(timestamp: string): string {
  const d = new Date(timestamp)
  return `${d.getDate()}/${d.getMonth() + 1} · ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

function formatDurationUntil(timestamp: string): string {
  const now = Date.now()
  const target = new Date(timestamp).getTime()
  const diffMs = target - now
  if (diffMs <= 0) return 'Đã hết hạn'
  const hours = Math.floor(diffMs / (1000 * 60 * 60))
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  if (days > 0) return `${days} ngày ${remainingHours} giờ`
  return `${hours} giờ`
}

// Khong co bang rieng cho "bang chung tung hang muc lam lai" (xem handleSubmitRework) - moi anh/ghi
// chu di kem 1 message than voi body theo 1 trong 2 quy uoc co dinh ("Anh hang muc: X" khi chi co
// anh, hoac "Hang muc "X": ghi chu" khi co ghi chu) - ham nay doc lai dung quy uoc do de hien thi
// cho Poster/Admin biet anh nao thuoc hang muc nao.
function reworkItemEvidence(messages: ComplaintMessageSummary[] | null, item: string): { attachments: ComplaintMessageSummary['attachments']; note: string }[] {
  if (!messages) return []
  const photoOnlyPrefix = `Ảnh hạng mục: ${item}`
  const notePrefix = `Hạng mục "${item}": `
  return messages
    .filter((m) => m.body === photoOnlyPrefix || m.body?.startsWith(notePrefix))
    .map((m) => ({
      attachments: m.attachments,
      note: m.body === photoOnlyPrefix ? '' : (m.body ?? '').slice(notePrefix.length),
    }))
    .filter((entry) => entry.attachments.length > 0 || entry.note)
}

// Them 1 message vao thread, bo qua neu id da co san - can thiet vi ca .then() cua REST (gui
// xong tra ve message luon) VA useComplaintSocket.onMessage (broadcast lai chinh message do cho
// ca nguoi gui) deu append cung 1 message, khong dedupe se hien thi lap 2 lan.
function appendUnique(prev: ComplaintMessageSummary[] | null, message: ComplaintMessageSummary): ComplaintMessageSummary[] {
  if (!prev) return [message]
  const index = prev.findIndex((m) => m.id === message.id)
  if (index === -1) return [...prev, message]
  const next = [...prev]
  next[index] = message
  return next
}

/** The 1 tin PROPOSAL trong thread khieu nai - rut gon tu PriceProposalCard.tsx (khong reactions/pin/reply vi ComplaintMessageSummary khong co cac field nay). */
function RefundProposalCard({ message, mine, busy, agreedAmount, paymentMethod, taskerName, onAccept, onReject }: {
  message: ComplaintMessageSummary
  mine: boolean
  busy: boolean
  agreedAmount: number | null
  paymentMethod: PaymentMethod | null
  taskerName: string
  onAccept: () => void
  onReject: () => void
}) {
  const active = message.proposalStatus === 'PENDING' || message.proposalStatus === 'ACCEPTED'
  const redo = message.isRedoOffer
  const amount = message.proposalAmount ?? 0
  const pct = agreedAmount && agreedAmount > 0 ? Math.round((amount / agreedAmount) * 100) : null
  const { taskerShare, platformShare } = splitRefundShare(amount, paymentMethod)
  return (
    <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
      <div
        style={{
          maxWidth: '84%',
          border: `var(--bw) solid ${active ? 'var(--amber-400)' : 'var(--border)'}`,
          background: active ? 'var(--money-tint)' : 'var(--surface-card)',
          borderRadius: 'var(--r-lg)',
          padding: 'var(--sp-4)',
          opacity: active ? 1 : 0.85,
        }}
      >
        <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 'var(--sp-2)' }}>
          <span className="tc-label" style={{ color: active ? 'var(--amber-700)' : undefined }}>
            {redo ? (mine ? 'Bạn đề xuất làm lại' : 'Đề xuất làm lại') : (mine ? 'Bạn đề xuất hoàn tiền' : 'Đề xuất hoàn tiền')}
          </span>
          <Badge tone={message.proposalStatus === 'ACCEPTED' ? 'success' : message.proposalStatus === 'REJECTED' ? 'danger' : message.proposalStatus === 'SUPERSEDED' ? 'neutral' : 'warning'}>
            {message.proposalStatus === 'ACCEPTED' ? 'Đã chấp nhận' : message.proposalStatus === 'REJECTED' ? 'Đã từ chối' : message.proposalStatus === 'SUPERSEDED' ? 'Đã thay thế' : 'Đang chờ'}
          </Badge>
        </div>
        {redo ? (
          <>
            {message.reworkItems && message.reworkItems.length > 0 && (
              <div className="flex flex-col gap-1">
                {message.reworkItems.map((item, i) => (
                  <div key={i} className="flex items-start gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.5 }}>
                    <span style={{ color: 'var(--teal-600)', fontWeight: 'var(--fw-bold)' }}>+</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}
            {message.body && (
              <p className="flex items-center gap-1" style={{ margin: message.reworkItems && message.reworkItems.length > 0 ? '6px 0 0' : 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                <Icon name="calendar" size={13} />
                {message.body}
              </p>
            )}
          </>
        ) : (
          <>
            <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: active ? 'var(--amber-700)' : 'var(--text-muted)' }}>
              {formatVnd(amount)}
            </span>
            {pct != null && (
              <p style={{ margin: '4px 0 0', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                {pct}% cho người đăng việc
              </p>
            )}
            {amount > 0 && (
              <p style={{ margin: '4px 0 0', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                {taskerName} trả {formatVnd(taskerShare)} · TaskConnect hoàn {formatVnd(platformShare)} phí
              </p>
            )}
            {message.body && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', marginTop: 4, lineHeight: 1.55 }}>{message.body}</p>}
          </>
        )}
        {message.proposalStatus === 'PENDING' && !mine && (
          <div className="flex gap-2 flex-wrap" style={{ marginTop: 'var(--sp-3)' }}>
            <Button size="sm" icon="check" disabled={busy} onClick={onAccept}>{redo ? 'Đồng ý' : `Đồng ý ${formatVnd(amount)}`}</Button>
            <Button variant="secondary" size="sm" icon="x" disabled={busy} onClick={onReject}>Từ chối</Button>
          </div>
        )}
        <p className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)' }}>
          Gửi {formatChatTime(message.createdAt)}
        </p>
      </div>
    </div>
  )
}

function ChatBubble({ message, mine, adminName }: { message: ComplaintMessageSummary; mine: boolean; adminName?: string | null }) {
  const isAdmin = !!adminName
  const adminTag = adminName && adminName.trim().toLowerCase() !== 'admin' ? `${adminName} · Admin` : 'Admin'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start', gap: 4 }}>
      {isAdmin && (
        <span className="flex items-center gap-1" style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--slate-500)' }}>
          <Icon name="shield" size={12} />
          {adminTag}
        </span>
      )}
      <div
        style={{
          maxWidth: '72%',
          background: isAdmin ? 'var(--info-tint)' : mine ? 'var(--brand-tint)' : 'var(--surface-card)',
          border: `var(--bw-hair) solid ${isAdmin ? 'var(--slate-100)' : 'var(--border-subtle)'}`,
          borderRadius: 'var(--r-lg)',
          padding: 'var(--sp-3) var(--sp-4)',
        }}
      >
        {message.body && <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{message.body}</p>}
        {message.attachments.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: message.attachments.length === 1 ? 'minmax(0, 220px)' : 'repeat(auto-fill, minmax(96px, 1fr))',
              gap: 'var(--sp-2)',
              marginTop: 'var(--sp-2)',
            }}
          >
            {message.attachments.map((a) => (
              a.fileType === 'VIDEO'
                ? <video key={a.id} src={a.fileUrl} controls style={{ width: '100%', borderRadius: 'var(--r-sm)' }} />
                : <a key={a.id} href={a.fileUrl} target="_blank" rel="noreferrer"><img src={a.fileUrl} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--r-sm)' }} /></a>
            ))}
          </div>
        )}
        <p className="tc-num" style={{ margin: 0, marginTop: 4, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{formatChatTime(message.createdAt)}</p>
      </div>
    </div>
  )
}

function EvidenceRequestRow({ message, isTarget, onAnswer }: { message: ComplaintMessageSummary; isTarget: boolean; onAnswer: () => void }) {
  return (
    <Card tone="sunken" padding="var(--sp-4)">
      <div className="flex items-start gap-3">
        <Icon name="search" size={18} style={{ color: 'var(--text-muted)', marginTop: 2 }} />
        <div className="flex flex-col gap-1" style={{ flex: 1 }}>
          <span className="flex items-center gap-2 flex-wrap">
            <strong style={{ fontSize: 'var(--fs-sm)' }}>Admin yêu cầu bổ sung bằng chứng</strong>
            {message.evidenceRequestPrivate && <Badge tone="neutral">Riêng tư · chỉ mình bạn thấy</Badge>}
          </span>
          {message.body && <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>{message.body}</p>}
          {message.evidenceRequestDueAt && (
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Hạn trả lời: {formatChatTime(message.evidenceRequestDueAt)}</span>
          )}
          {isTarget && !message.evidenceRequestAnswered && (
            <Button size="sm" variant="secondary" icon="upload" onClick={onAnswer} style={{ marginTop: 'var(--sp-2)', alignSelf: 'flex-start' }}>
              Bổ sung bằng chứng
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

function RoomMemberRow({ name, role, isAdmin }: { name: string; role: string; isAdmin?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span
        style={{
          width: 32,
          height: 32,
          flex: 'none',
          borderRadius: '50%',
          background: isAdmin ? 'var(--info-tint)' : 'var(--brand-tint)',
          color: isAdmin ? 'var(--slate-500)' : 'var(--teal-700)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 'var(--fw-bold)',
          fontSize: 'var(--fs-sm)',
        }}
      >
        {isAdmin ? <Icon name="shield" size={15} /> : name.charAt(0).toUpperCase()}
      </span>
      <span className="flex flex-col" style={{ minWidth: 0 }}>
        <span style={{ fontWeight: 'var(--fw-medium)', fontSize: 'var(--fs-sm)' }}>{name}</span>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{role}</span>
      </span>
    </div>
  )
}

/**
 * Man chi tiet 1 khieu nai (/khieu-nai/:id, screen 03/04/05) - thread thuong luong/phan xu, dung
 * chung cho Poster va Tasker. Khong co GET /complaints/{id} rieng (xem ComplaintController.java),
 * nen fetch qua listComplaintsAsPoster()/listComplaintsAsTasker() (dung endpoint theo
 * activeRole, giong KhieuNaiListPage.tsx) roi tim theo id - giu tuoi qua useComplaintSocket
 * (onStatusChange) va qua ComplaintSummary tra ve tu cac action (accept/reject/withdraw/arbitration).
 */
export function KhieuNaiDetailPage() {
  const { complaintId } = useParams<{ complaintId: string }>()
  const navigate = useNavigate()
  const pushToast = useToastStore((state) => state.pushToast)
  const activeRole = useAuthStore((state) => state.activeRole)
  const viewerAccountId = useAuthStore((state) => state.session?.account.id) ?? ''

  const isPoster = activeRole === 'poster'

  const [complaint, setComplaint] = useState<ComplaintSummary | null>(null)
  const [counterpart, setCounterpart] = useState<PublicProfileResponse | null>(null)
  const [viewerProfile, setViewerProfile] = useState<PublicProfileResponse | null>(null)
  const [adminProfiles, setAdminProfiles] = useState<Record<string, PublicProfileResponse>>({})
  const [messages, setMessages] = useState<ComplaintMessageSummary[] | null>(null)
  const [obligation, setObligation] = useState<RefundObligationSummary | null>(null)
  const [agreedAmount, setAgreedAmount] = useState<number | null>(null)
  const [budgetAmount, setBudgetAmount] = useState<number | null>(null)
  const [bookingCompletedAt, setBookingCompletedAt] = useState<string | null>(null)
  const [bookingTaskId, setBookingTaskId] = useState<string | null>(null)
  const [bookingPaymentMethod, setBookingPaymentMethod] = useState<PaymentMethod | null>(null)
  const [bookingApplicationId, setBookingApplicationId] = useState<string | null>(null)
  const [bookingStatus, setBookingStatus] = useState<BookingStatus | null>(null)
  const [reworkDueAt, setReworkDueAt] = useState<string | null>(null)
  const [reworkSubmittedAt, setReworkSubmittedAt] = useState<string | null>(null)
  const [reworkReviewDueAt, setReworkReviewDueAt] = useState<string | null>(null)
  // Key theo INDEX (khong phai ten hang muc) - 2 hang muc co the trung ten (vd nguoi dung go
  // "xd" 2 lan), key theo ten se lam 2 hang muc dung CHUNG 1 o checked/anh/ghi chu (bug nguoi dung
  // bao cao 2026-11-10: "nhap anh o day thi ca 2 noi deu nhan").
  const [reworkChecked, setReworkChecked] = useState<Record<number, boolean>>({})
  // Doi tu 1 khu upload + 1 o ghi chu CHUNG sang rieng cho tung hang muc (2026-11-10, phan hoi
  // nguoi dung "ở từng item hạng mục sẽ có chỗ upload ảnh riêng... ghi chú cũng nên chia làm 2") -
  // moi hang muc gui anh+ghi chu thanh 1 tin nhan rieng (sendComplaintMessage, da ho tro
  // attachments san) ngay sau khi submitRework() thanh cong, KHONG can them cot/bang moi o BE
  // (submitRework() van chi nhan 1 attachmentFileUrls dung chung cho ca lan nop, gio luon truyen
  // rong vi anh+ghi chu da di kem theo tin nhan rieng tung muc).
  const [reworkItemFiles, setReworkItemFiles] = useState<Record<number, EvidenceFile[]>>({})
  const [reworkItemNotes, setReworkItemNotes] = useState<Record<number, string>>({})
  const [rejectReworkOpen, setRejectReworkOpen] = useState(false)
  const [rejectReworkReason, setRejectReworkReason] = useState('')
  const [chatRevealed, setChatRevealed] = useState(false)
  const [bankAccounts, setBankAccounts] = useState<BankAccountSummary[] | null>(null)
  const [changingBank, setChangingBank] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [proposeOpen, setProposeOpen] = useState(false)
  const [proposeOutcome, setProposeOutcome] = useState<ComplaintOutcome>('PARTIAL_REFUND')
  const [proposeAmount, setProposeAmount] = useState('')
  const [proposeNote, setProposeNote] = useState('')
  // Doi tu Textarea nhieu dong sang todo-list "+" tung hang muc + "Ngay lam" (2026-11-10, phan
  // hoi nguoi dung) - proposeReworkItems la danh sach da chot, proposeReworkItemDraft la o nhap
  // dang go truoc khi bam "+". proposeReworkDate duoc ghep vao note (BE khong co field rieng cho
  // ngay lam, xem SendProposalRequest.java) duoi dang "Ngay lam: dd/mm/yyyy".
  const [proposeReworkItems, setProposeReworkItems] = useState<string[]>([])
  const [proposeReworkItemDraft, setProposeReworkItemDraft] = useState('')
  const [proposeReworkDate, setProposeReworkDate] = useState('')
  const [reviewingProposal, setReviewingProposal] = useState<ComplaintMessageSummary | null>(null)
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false)
  const [evidenceTarget, setEvidenceTarget] = useState<ComplaintMessageSummary | null>(null)
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFile[]>([])
  const [attachDialogOpen, setAttachDialogOpen] = useState(false)
  const [attachFiles, setAttachFiles] = useState<EvidenceFile[]>([])
  const listRef = useRef<HTMLDivElement>(null)
  // Them 2026-11-10 (phan hoi nguoi dung) - chi tu mo dialog "De xuat giai quyet" 1 lan cho moi
  // complaintId, tranh viec no tu mo lai sau khi nguoi dung da bam Huy.
  const autoOpenedProposeRef = useRef<string | null>(null)

  useEffect(() => {
    if (!complaintId) return
    const load = activeRole === 'tasker' ? listComplaintsAsTasker : listComplaintsAsPoster
    load()
      .then((list) => {
        // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co khieu nai nao).
        const found = (list ?? []).find((c) => c.id === complaintId) ?? null
        setComplaint(found)
        if (!found) setLoadError('Không tìm thấy khiếu nại này.')
      })
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được khiếu nại.'))
    // "?? []" - cung bug 204->undefined, vd khieu nai moi mo chua co tin nhan nao.
    listComplaintMessages(complaintId).then((list) => setMessages(list ?? [])).catch(() => setMessages([]))
    findRefundObligation(complaintId).then(setObligation).catch(() => setObligation(null))
  }, [complaintId, activeRole])

  // Them 2026-11-10 (phan hoi nguoi dung) - Poster mo khieu nai voi requestedOutcome=REDO_NO_REFUND
  // nhung chua tung gui de xuat nao (lan dau mo thread chat) thi tu mo san dialog "De xuat giai
  // quyet" voi tab Lam lai duoc chon san, thay vi bat nguoi dung tu bam nut hinh dong tien.
  useEffect(() => {
    if (!complaint || messages === null || !complaintId) return
    if (autoOpenedProposeRef.current === complaintId) return
    autoOpenedProposeRef.current = complaintId
    const hasAnyProposal = messages.some((m) => m.messageType === 'PROPOSAL')
    if (isPoster && complaint.status === 'NEGOTIATING' && complaint.requestedOutcome === 'REDO_NO_REFUND' && !hasAnyProposal) {
      setProposeOutcome('REDO_NO_REFUND')
      setProposeOpen(true)
    }
  }, [complaint, messages, complaintId, isPoster])

  useEffect(() => {
    if (!complaint) return
    const counterpartId = activeRole === 'tasker' ? complaint.posterId : complaint.taskerId
    getPublicProfile(counterpartId).then(setCounterpart).catch(() => setCounterpart(null))
    if (!isPoster) {
      getPublicProfile(viewerAccountId).then(setViewerProfile).catch(() => setViewerProfile(null))
    }
    resolveBookingRedirect(complaint.bookingId)
      .then(
        (
          { taskId, applicationId },
        ): Promise<
          | {
              agreedPriceAmount: number | null
              bookingCompletedAt: string | null
              budgetAmount: number | null
              taskId: string
              applicationId: string
              paymentMethod: PaymentMethod | null
              bookingStatus: BookingStatus | null
              reworkDueAt: string | null
              reworkSubmittedAt: string | null
              reworkReviewDueAt: string | null
            }
          | undefined
        > =>
          isPoster
            ? Promise.all([getTask(taskId), getTaskApplicants(taskId)]).then(([task, applicants]) => {
                const app = applicants.find((a) => a.id === applicationId)
                return app
                  ? {
                      agreedPriceAmount: app.agreedPriceAmount, bookingCompletedAt: app.bookingCompletedAt, budgetAmount: task.budgetAmount,
                      taskId, applicationId, paymentMethod: app.paymentMethod ?? null, bookingStatus: app.bookingStatus,
                      reworkDueAt: app.reworkDueAt, reworkSubmittedAt: app.reworkSubmittedAt, reworkReviewDueAt: app.reworkReviewDueAt,
                    }
                  : undefined
              })
            : getMyApplications().then((applications) => {
                const app = applications.find((a) => a.applicationId === applicationId)
                return app
                  ? {
                      agreedPriceAmount: app.agreedPriceAmount, bookingCompletedAt: app.bookingCompletedAt, budgetAmount: app.taskBudgetAmount,
                      taskId, applicationId, paymentMethod: app.paymentMethod ?? null, bookingStatus: app.bookingStatus,
                      reworkDueAt: app.reworkDueAt, reworkSubmittedAt: app.reworkSubmittedAt, reworkReviewDueAt: app.reworkReviewDueAt,
                    }
                  : undefined
              }),
      )
      .then((info) => {
        if (info) {
          setAgreedAmount(info.agreedPriceAmount)
          setBookingCompletedAt(info.bookingCompletedAt ?? null)
          setBudgetAmount(info.budgetAmount)
          setBookingTaskId(info.taskId)
          setBookingPaymentMethod(info.paymentMethod)
          setBookingApplicationId(info.applicationId)
          setBookingStatus(info.bookingStatus)
          setReworkDueAt(info.reworkDueAt)
          setReworkSubmittedAt(info.reworkSubmittedAt)
          setReworkReviewDueAt(info.reworkReviewDueAt)
        }
      })
      .catch((error) => {
        console.error('Không tải được thông tin thanh toán của khiếu nại.', error)
        setAgreedAmount(null)
        setBookingCompletedAt(null)
        setBudgetAmount(null)
        setBookingTaskId(null)
      })
    if (isPoster) {
      getBankAccountsForRefund().then(setBankAccounts).catch(() => setBankAccounts([]))
    }
  }, [complaint, activeRole, isPoster, viewerAccountId])

  useEffect(() => {
    if (!complaint || !messages) return
    const adminIds = new Set(
      messages
        .map((m) => m.senderAccountId)
        .filter((id): id is string => !!id && id !== complaint.posterId && id !== complaint.taskerId && !adminProfiles[id]),
    )
    adminIds.forEach((id) => {
      getPublicProfile(id)
        .then((profile) => setAdminProfiles((prev) => ({ ...prev, [id]: profile })))
        .catch(() => {})
    })
  }, [complaint, messages, adminProfiles])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages])

  useComplaintSocket({
    complaintId: complaintId ?? null,
    onMessage: (message) => setMessages((prev) => appendUnique(prev, message)),
    onStatusChange: (next) => setComplaint(next),
  })

  const mine = (message: ComplaintMessageSummary) => message.senderAccountId === viewerAccountId
  const isNegotiating = complaint?.status === 'NEGOTIATING'
  const isArbitration = complaint?.status === 'ARBITRATION'
  const isOpen = isNegotiating || isArbitration
  const isTasker = !isPoster
  const isInRework = bookingStatus === 'IN_REWORK'
  const reworkChecklist = complaint?.reworkItems ?? []
  const taskerName = isPoster ? (counterpart?.fullName ?? 'Tasker') : (viewerProfile?.fullName ?? 'Tasker')
  const posterName = isPoster ? (viewerProfile?.fullName ?? 'Bạn') : (counterpart?.fullName ?? 'Người đăng việc')

  // Phan xu: nguoi gui khong phai Poster/Tasker cua khieu nai nay chinh la Admin (sendMessage() dung
  // chung endpoint cho ca 3 vai - xem ComplaintFacadeImpl.requireParticipantOrAdmin()).
  const isAdminSender = (senderAccountId: string | null | undefined) =>
    !!complaint && !!senderAccountId && senderAccountId !== complaint.posterId && senderAccountId !== complaint.taskerId
  const adminProfile = useMemo(() => {
    const adminId = messages?.map((m) => m.senderAccountId).find((id) => isAdminSender(id))
    return adminId ? adminProfiles[adminId] ?? null : null
  }, [messages, adminProfiles, complaint])
  const proposalMessages = useMemo(() => messages?.filter((m) => m.messageType === 'PROPOSAL') ?? [], [messages])
  const refundBankLabel = useMemo(() => {
    const account = bankAccounts?.find((a) => a.id === complaint?.refundBankAccountId)
    return account ? `${bankNameByBin(account.bankBin)} ${account.maskedAccountNumber}` : null
  }, [bankAccounts, complaint?.refundBankAccountId])

  const pendingMyProposal = useMemo(
    () => (messages ?? []).some((m) => m.messageType === 'PROPOSAL' && m.proposalStatus === 'PENDING' && mine(m)),
    [messages, viewerAccountId],
  )

  // De xuat theo outcome chon trong Dialog "De xuat so tien hoan": PARTIAL_REFUND dung so proposeAmount
  // nguoi dung go/chon theo %, FULL_REFUND khoa cung proposeAmountCap, REDO_NO_REFUND gui amount=0
  // (khong doi tien) va gan nhan "Yeu cau lam lai" vao dau loi nhan vi SendProposalRequest khong co
  // field outcome rieng (xem SendProposalRequest.java) - chi note la noi duy nhat the hien y dinh nay.
  // proposeAmountCap: agreedAmount (gia chot that cua booking) la nguon chuan, nhung co booking
  // (vd moi truc tiep Tasker, chua tung qua "chot gia") khong co agreedPriceAmount -> null. Fallback
  // sang budgetAmount (gia goc cua task/booking) truoc, KHONG duoc fallback sang
  // complaint.requestedAmount (so tien poster da de xuat o 1 vong truoc) - lam vay se khien % cua 1
  // de xuat doi (vd Tasker tu choi 50% roi de xuat lai 25%) tinh tren SO TIEN DE XUAT TRUOC thay vi
  // tren GIA GOC booking (bug nguoi dung bao cao 2026-11-09: 25% cua 100.000 phai la 25.000, khong
  // phai 25% cua 50.000 da de xuat truoc do = 12.500). requestedAmount chi con la tran cuoi cung khi
  // ca agreedAmount va budgetAmount deu null (truong hop rat hiem).
  const proposeAmountCap = agreedAmount ?? budgetAmount ?? complaint?.requestedAmount ?? null
  const proposeAmountValue = Number(proposeAmount.replace(/\D/g, '')) || 0
  const canSubmitPropose = proposeOutcome === 'FULL_REFUND'
    ? proposeAmountCap != null && proposeAmountCap > 0
    : proposeOutcome === 'PARTIAL_REFUND'
      ? proposeAmountValue > 0 && proposeAmountCap != null && proposeAmountValue <= proposeAmountCap
      : proposeReworkItems.length > 0
  const submitPropose = () => {
    if (proposeOutcome === 'FULL_REFUND') {
      handlePropose(proposeAmountCap ?? 0, proposeNote.trim())
    } else if (proposeOutcome === 'PARTIAL_REFUND') {
      handlePropose(proposeAmountValue, proposeNote.trim())
    } else {
      const note = proposeReworkDate ? `Ngày làm: ${formatDateInputToVn(proposeReworkDate)}` : ''
      handlePropose(0, note, true, proposeReworkItems)
    }
  }

  const handleSend = () => {
    if (!complaintId || (!body.trim() && attachFiles.length === 0)) return
    setSending(true)
    ;(async () => {
      const urls: string[] = []
      for (const item of attachFiles) {
        const { uploadUrl, objectKey } = await createComplaintAttachmentUploadUrl(complaintId, item.file.type, item.kind)
        await uploadComplaintAttachment(uploadUrl, item.file)
        urls.push(objectKey)
      }
      const message = await sendComplaintMessage(complaintId, body.trim() || '', urls)
      setMessages((prev) => appendUnique(prev, message))
      setBody('')
      setAttachFiles([])
    })()
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Gửi tin nhắn thất bại.'))
      .finally(() => setSending(false))
  }

  const handleSendAttachments = () => {
    if (!complaintId || attachFiles.length === 0) return
    setActionBusy(true)
    ;(async () => {
      const urls: string[] = []
      for (const item of attachFiles) {
        const { uploadUrl, objectKey } = await createComplaintAttachmentUploadUrl(complaintId, item.file.type, item.kind)
        await uploadComplaintAttachment(uploadUrl, item.file)
        urls.push(objectKey)
      }
      const message = await sendComplaintMessage(complaintId, body.trim() || '', urls)
      setMessages((prev) => appendUnique(prev, message))
      setAttachDialogOpen(false)
      setAttachFiles([])
      if (body.trim()) setBody('')
    })()
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Gửi tệp đính kèm thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handlePropose = (amountVnd: number, note: string, isRedoOffer = false, reworkItems?: string[]) => {
    if (!complaintId) return
    setActionBusy(true)
    sendComplaintProposal(complaintId, amountVnd, note || undefined, isRedoOffer, reworkItems)
      .then((message) => {
        setMessages((prev) => appendUnique(prev, message))
        setProposeOpen(false)
        setProposeOutcome('PARTIAL_REFUND')
        setProposeAmount('')
        setProposeNote('')
        setProposeReworkItems([])
        setProposeReworkItemDraft('')
        setProposeReworkDate('')
      })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Gửi đề xuất thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleAcceptProposal = (messageId: string) => {
    if (!complaintId) return
    setActionBusy(true)
    acceptComplaintProposal(complaintId, messageId)
      .then((next) => {
        setComplaint(next)
        setMessages((prev) => prev?.map((m) => (m.id === messageId ? { ...m, proposalStatus: 'ACCEPTED' } : m)) ?? prev)
      })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Thao tác thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleConfirmAcceptProposal = () => {
    if (!reviewingProposal) return
    handleAcceptProposal(reviewingProposal.id)
    setReviewingProposal(null)
  }

  const handleRejectProposal = (messageId: string) => {
    if (!complaintId) return
    setActionBusy(true)
    rejectComplaintProposal(complaintId, messageId)
      .then(() => setMessages((prev) => prev?.map((m) => (m.id === messageId ? { ...m, proposalStatus: 'REJECTED' } : m)) ?? prev))
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Thao tác thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleRequestArbitration = () => {
    if (!complaintId) return
    setActionBusy(true)
    requestArbitration(complaintId)
      .then(setComplaint)
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Thao tác thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleWithdraw = () => {
    if (!complaintId) return
    setActionBusy(true)
    withdrawComplaint(complaintId)
      .then(() => { setWithdrawConfirmOpen(false); navigate('/khieu-nai') })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Rút khiếu nại thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleRequestCheckoutLink = () => {
    if (!complaintId) return
    setActionBusy(true)
    requestRefundCheckoutLink(complaintId)
      .then((ob) => { setObligation(ob); if (ob.checkoutUrl) window.location.href = ob.checkoutUrl })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Không tạo được link thanh toán.'))
      .finally(() => setActionBusy(false))
  }

  const handleSendEvidence = () => {
    if (!complaintId || !evidenceTarget) return
    setActionBusy(true)
    ;(async () => {
      const urls: string[] = []
      for (const item of evidenceFiles) {
        const { uploadUrl, objectKey } = await createComplaintAttachmentUploadUrl(complaintId, item.file.type, item.kind)
        await uploadComplaintAttachment(uploadUrl, item.file)
        urls.push(objectKey)
      }
      const message = await sendComplaintMessage(complaintId, 'Bằng chứng bổ sung theo yêu cầu Admin', urls)
      setMessages((prev) => appendUnique(prev?.map((m) => (m.id === evidenceTarget.id ? { ...m, evidenceRequestAnswered: true } : m)) ?? null, message))
      setEvidenceTarget(null)
      setEvidenceFiles([])
    })()
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Gửi bằng chứng thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleChangeBankAccount = (bankAccountId: string) => {
    if (!complaintId) return
    setActionBusy(true)
    updateComplaintRefundBankAccount(complaintId, bankAccountId)
      .then((updated) => {
        setComplaint(updated)
        setChangingBank(false)
        pushToast('success', 'Đã đổi tài khoản nhận hoàn tiền.')
      })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Đổi tài khoản thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleSubmitRework = () => {
    if (!bookingApplicationId || !complaintId) return
    const items = complaint?.reworkItems ?? []
    const checkedItems = items.filter((_, i) => reworkChecked[i])
    setActionBusy(true)
    ;(async () => {
      const summary = await submitRework(bookingApplicationId, checkedItems, undefined, [])
      setBookingStatus(summary.status)
      setReworkSubmittedAt(summary.reworkSubmittedAt)
      setReworkReviewDueAt(summary.reworkReviewDueAt)
      // Gui anh + ghi chu cua tung hang muc thanh 1 tin nhan rieng (giu dung thu tu hang muc) ngay
      // sau khi nop thanh cong, de nguoi dang viec thay ro anh/ghi chu nao thuoc hang muc nao khi
      // nghiem thu.
      for (let i = 0; i < items.length; i++) {
        const files = reworkItemFiles[i] ?? []
        const note = (reworkItemNotes[i] ?? '').trim()
        if (files.length === 0 && !note) continue
        const urls: string[] = []
        for (const f of files) {
          const { uploadUrl, objectKey } = await createComplaintAttachmentUploadUrl(complaintId, f.file.type, f.kind)
          await uploadComplaintAttachment(uploadUrl, f.file)
          urls.push(objectKey)
        }
        const body = note ? `Hạng mục "${items[i]}": ${note}` : `Ảnh hạng mục: ${items[i]}`
        await sendComplaintMessage(complaintId, body, urls)
      }
      setReworkChecked({})
      setReworkItemFiles({})
      setReworkItemNotes({})
      listComplaintMessages(complaintId).then(setMessages).catch(() => {})
      pushToast('success', 'Đã nộp kết quả làm lại.')
    })()
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Nộp kết quả làm lại thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleConfirmRework = () => {
    if (!bookingApplicationId) return
    setActionBusy(true)
    confirmRework(bookingApplicationId)
      .then((summary) => {
        setBookingStatus(summary.status)
        pushToast('success', 'Đã xác nhận đạt yêu cầu.')
      })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Thao tác thất bại.'))
      .finally(() => setActionBusy(false))
  }

  const handleRejectRework = () => {
    if (!bookingApplicationId || !rejectReworkReason.trim()) return
    const reason = rejectReworkReason.trim()
    setActionBusy(true)
    rejectRework(bookingApplicationId, reason)
      .then((summary) => {
        setBookingStatus(summary.status)
        setRejectReworkOpen(false)
        setRejectReworkReason('')
        // Cap nhat lac quan ngay (2026-11-10, sua bug the "Nghiem thu ket qua lam lai" con hien
        // mot luc sau khi tu choi) thay vi doi round-trip load() ben duoi moi an the di - complaint
        // chac chan da reopen vi rejectRework() da tra ve 200.
        setComplaint((prev) => (prev ? { ...prev, status: 'ARBITRATION', isReopened: true, reworkFailReason: reason } : prev))
        if (complaintId) {
          const load = activeRole === 'tasker' ? listComplaintsAsTasker : listComplaintsAsPoster
          load().then((list) => setComplaint((list ?? []).find((c) => c.id === complaintId) ?? null)).catch(() => {})
        }
        pushToast('success', 'Đã mở lại khiếu nại để Admin phân xử.')
      })
      .catch((error) => pushToast('danger', error instanceof ApiError ? error.message : 'Thao tác thất bại.'))
      .finally(() => setActionBusy(false))
  }

  if (loadError) {
    return (
      <AppShell navValue="complaints" title="Khiếu nại">
        <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>
      </AppShell>
    )
  }

  if (!complaint || messages == null) {
    return (
      <AppShell navValue="complaints" title="Khiếu nại">
        <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
      </AppShell>
    )
  }

  // Rut ra thanh ham dung lai o 2 cho: the chat luon hien (khieu nai dang mo) va the chat an/hien
  // qua nut "Xem lai trao doi" (khieu nai da dong, xem renderClosedLayout).
  const renderMessageList = () => (
    <>
      {messages.length === 0 && (
        <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', textAlign: 'center' }}>Chưa có tin nhắn nào.</p>
      )}
      {messages.map((message) => {
        if (message.messageType === 'SYSTEM') {
          return <SystemMessageRow key={message.id} body={message.body ?? ''} createdAt={message.createdAt} />
        }
        if (message.messageType === 'PROPOSAL') {
          return (
            <RefundProposalCard
              key={message.id}
              message={message}
              mine={mine(message)}
              busy={actionBusy}
              agreedAmount={agreedAmount}
              paymentMethod={bookingPaymentMethod}
              taskerName={taskerName}
              onAccept={() => setReviewingProposal(message)}
              onReject={() => handleRejectProposal(message.id)}
            />
          )
        }
        if (message.messageType === 'EVIDENCE_REQUEST') {
          return (
            <EvidenceRequestRow
              key={message.id}
              message={message}
              isTarget={message.evidenceRequestTargetUserId === viewerAccountId}
              onAnswer={() => setEvidenceTarget(message)}
            />
          )
        }
        const admin = isAdminSender(message.senderAccountId)
        return (
          <ChatBubble
            key={message.id}
            message={message}
            mine={mine(message)}
            adminName={admin ? (adminProfiles[message.senderAccountId ?? '']?.fullName ?? 'Admin') : null}
          />
        )
      })}
    </>
  )

  const allAttachments = messages.flatMap((m) => m.attachments)

  return (
    <AppShell
      navValue="complaints"
      title={isArbitration ? 'Phòng phân xử' : 'Khiếu nại'}
      subtitle={isArbitration ? `${posterName} · ${taskerName}${adminProfile ? ` · ${adminProfile.fullName}` : ''}` : (counterpart?.fullName ?? undefined)}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-6)', alignItems: 'flex-start' }}>
        <div className="flex flex-col gap-4" style={{ flex: '1 1 600px', minWidth: 0 }}>
          <Card padding="var(--sp-5)">
            <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 'var(--sp-4)' }}>
              <strong>{COMPLAINT_REASON_LABEL[complaint.reason]}</strong>
              <Badge tone={COMPLAINT_STATUS_TONE[complaint.status]}>{COMPLAINT_STATUS_LABEL[complaint.status]}</Badge>
            </div>
            <ComplaintStepIndicator
              current={phaseIndexFor(complaint.status)}
              meta={[
                formatShortDateTime(complaint.createdAt),
                isNegotiating && complaint.negotiationExpiresAt
                  ? `Còn ${formatDurationUntil(complaint.negotiationExpiresAt)}`
                  : null,
                'Nếu chưa thống nhất',
                null,
              ]}
            />
          </Card>

          {complaint.isReopened && complaint.reworkFailReason && (
            <Alert tone="warning" title="Khiếu nại đã được mở lại">
              Lần làm lại trước chưa đạt: {complaint.reworkFailReason}. Admin sẽ xem xét và ra quyết định cuối cùng.
            </Alert>
          )}

          {isInRework && !complaint.isReopened && isTasker && !reworkSubmittedAt && (
            <Card padding="var(--sp-5)">
              <div className="tc-label flex items-center gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
                <Icon name="refresh-cw" size={15} />
                Nộp kết quả làm lại
              </div>
              {reworkDueAt && (
                <p style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                  Hạn nộp: còn {formatDurationUntil(reworkDueAt)} (đến {formatChatTime(reworkDueAt)}).
                </p>
              )}
              {reworkChecklist.length > 0 && (
                <div className="flex flex-col gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
                  {reworkChecklist.map((item, i) => (
                    <ReworkItemRow
                      key={i}
                      index={i}
                      label={item}
                      checked={!!reworkChecked[i]}
                      onToggle={() => setReworkChecked((prev) => ({ ...prev, [i]: !prev[i] }))}
                      disabled={actionBusy}
                    >
                      <EvidenceUploader
                        files={reworkItemFiles[i] ?? []}
                        onChange={(files) => setReworkItemFiles((prev) => ({ ...prev, [i]: files }))}
                        disabled={actionBusy}
                        maxFiles={4}
                      />
                      <Field label="Ghi chú cho hạng mục này">
                        <Textarea
                          rows={2}
                          value={reworkItemNotes[i] ?? ''}
                          onChange={(e) => setReworkItemNotes((prev) => ({ ...prev, [i]: e.target.value }))}
                          disabled={actionBusy}
                        />
                      </Field>
                    </ReworkItemRow>
                  ))}
                </div>
              )}
              <Button
                icon="check"
                block
                disabled={actionBusy || (reworkChecklist.length > 0 && !reworkChecklist.every((_, i) => reworkChecked[i]))}
                onClick={handleSubmitRework}
              >
                {actionBusy ? 'Đang nộp…' : 'Nộp kết quả làm lại'}
              </Button>
            </Card>
          )}

          {isInRework && !complaint.isReopened && isTasker && reworkSubmittedAt && (
            <Alert tone="info" title="Đã nộp kết quả làm lại">
              Đang chờ {posterName} nghiệm thu{reworkReviewDueAt ? ` (quá hạn ${formatChatTime(reworkReviewDueAt)} sẽ tự coi là đạt)` : ''}.
            </Alert>
          )}

          {isInRework && !complaint.isReopened && isPoster && !reworkSubmittedAt && (
            <Alert tone="info" title="Đang chờ làm lại">
              {taskerName} đang làm lại theo hạng mục đã thống nhất{reworkDueAt ? `, hạn nộp ${formatChatTime(reworkDueAt)}` : ''}.
            </Alert>
          )}

          {isInRework && !complaint.isReopened && isPoster && reworkSubmittedAt && (
            <Card padding="var(--sp-5)">
              <div className="tc-label flex items-center gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
                <Icon name="refresh-cw" size={15} />
                Nghiệm thu kết quả làm lại
              </div>
              <p style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                {taskerName} đã nộp kết quả làm lại — xem lại trao đổi bên dưới để kiểm tra.
                {reworkReviewDueAt && ` Còn ${formatDurationUntil(reworkReviewDueAt)}, quá hạn sẽ tự coi là đạt.`}
              </p>
              {reworkChecklist.length > 0 && (
                <div className="flex flex-col gap-2" style={{ marginBottom: 'var(--sp-3)' }}>
                  {reworkChecklist.map((item, i) => {
                    const evidence = reworkItemEvidence(messages, item)
                    return (
                      <ReworkItemRow key={i} index={i} label={item} statusLabel="Chờ xác nhận" statusTone="warning">
                        {evidence.length > 0 && (
                          <div className="flex flex-col gap-2">
                            {evidence.map((entry, j) => (
                              <div key={j} className="flex flex-col gap-1">
                                {entry.attachments.length > 0 && (
                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 'var(--sp-2)' }}>
                                    {entry.attachments.map((a) => (
                                      a.fileType === 'VIDEO'
                                        ? <video key={a.id} src={a.fileUrl} controls style={{ width: '100%', borderRadius: 'var(--r-sm)' }} />
                                        : (
                                          <a key={a.id} href={a.fileUrl} target="_blank" rel="noreferrer">
                                            <img src={a.fileUrl} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--r-sm)' }} />
                                          </a>
                                        )
                                    ))}
                                  </div>
                                )}
                                {entry.note && (
                                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>{entry.note}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </ReworkItemRow>
                    )
                  })}
                </div>
              )}
              <div className="flex gap-3 flex-wrap">
                <Button icon="check" disabled={actionBusy} onClick={handleConfirmRework}>Xác nhận đạt yêu cầu</Button>
                <Button variant="danger" icon="x" disabled={actionBusy} onClick={() => setRejectReworkOpen(true)}>
                  Chưa đạt, yêu cầu hoàn tiền
                </Button>
              </div>
            </Card>
          )}

          {!isOpen && (
            obligation ? (
              <RefundObligationCard
                obligation={obligation}
                complaint={complaint}
                viewerIsPoster={isPoster}
                taskerName={taskerName}
                posterName={posterName}
                refundBankLabel={refundBankLabel}
                busy={actionBusy}
                onPay={handleRequestCheckoutLink}
              />
            ) : (
              <ComplaintClosedSummaryCard
                complaint={complaint}
                viewerIsPoster={isPoster}
                taskerName={taskerName}
                posterName={posterName}
                isInRework={isInRework}
                reworkDueAt={reworkDueAt}
                reworkSubmittedAt={reworkSubmittedAt}
                reworkReviewDueAt={reworkReviewDueAt}
              />
            )
          )}

          {!isOpen && (
            <Card padding="0">
              <button
                type="button"
                onClick={() => setChatRevealed((v) => !v)}
                className="tc-press flex items-center gap-2"
                style={{ width: '100%', padding: 'var(--sp-4) var(--sp-5)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-link)' }}
              >
                <Icon name="message-circle" size={16} />
                {chatRevealed ? 'Ẩn trao đổi' : 'Xem lại trao đổi'}
              </button>
              {chatRevealed && (
                <div ref={listRef} className="flex flex-col gap-3" style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', maxHeight: 420, overflowY: 'auto', padding: 'var(--sp-5)' }}>
                  {renderMessageList()}
                </div>
              )}
            </Card>
          )}

          {isOpen && (reviewingProposal ? (
            <ProposalReviewPanel
              proposal={reviewingProposal}
              posterName={posterName}
              taskerName={taskerName}
              proposerIsPoster={reviewingProposal.senderAccountId === complaint.posterId}
              bankAccountLabel={refundBankLabel}
              paymentMethod={bookingPaymentMethod}
              busy={actionBusy}
              onBack={() => setReviewingProposal(null)}
              onReject={() => { handleRejectProposal(reviewingProposal.id); setReviewingProposal(null) }}
              onAccept={handleConfirmAcceptProposal}
            />
          ) : (
          <Card padding="0" style={{ display: 'flex', flexDirection: 'column', height: 520 }}>
            <div ref={listRef} className="flex flex-col gap-3" style={{ flex: 1, overflowY: 'auto', padding: 'var(--sp-5)' }}>
              {renderMessageList()}
            </div>
            {isOpen && (
              <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', padding: 'var(--sp-4) var(--sp-5)' }}>
                <div className="flex gap-2 items-center">
                  <IconButton
                    icon="paperclip"
                    label="Đính kèm"
                    title="Đính kèm ảnh/video"
                    size="sm"
                    variant="ghost"
                    disabled={sending || actionBusy}
                    onClick={() => setAttachDialogOpen(true)}
                  />
                  {isNegotiating && (
                    <IconButton
                      icon="hand-coins"
                      label="Kèm đề xuất hoàn tiền"
                      title="Kèm đề xuất hoàn tiền"
                      size="sm"
                      variant="ghost"
                      disabled={pendingMyProposal || actionBusy || sending}
                      onClick={() => setProposeOpen(true)}
                    />
                  )}
                  <div className="flex-1" style={{ minWidth: 0 }}>
                    <Input
                      placeholder="Nhập tin nhắn…"
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !sending && (body.trim() || attachFiles.length > 0)) handleSend() }}
                      disabled={sending}
                    />
                  </div>
                  <Button icon="send" disabled={sending || (!body.trim() && attachFiles.length === 0)} onClick={handleSend}>Gửi</Button>
                </div>
                {attachFiles.length > 0 && (
                  <div className="flex gap-2 items-center flex-wrap" style={{ marginTop: 'var(--sp-2)', padding: 'var(--sp-2)', background: 'var(--paper-1)', borderRadius: 'var(--r-md)' }}>
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{attachFiles.length} tệp đính kèm</span>
                    <button
                      className="tc-link-btn"
                      type="button"
                      onClick={() => setAttachFiles([])}
                      style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-link)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                    >
                      Xoá
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>
          ))}
        </div>

        <div className="flex flex-col gap-4" style={{ flex: '0 1 340px', minWidth: 280, position: 'sticky', top: 'var(--sp-5)' }}>
          {isOpen && agreedAmount != null && bookingCompletedAt && (
            <Card padding="var(--sp-5)">
              <div className="tc-label flex items-center gap-2" style={{ marginBottom: 'var(--sp-2)' }}>
                <Icon name="hand-coins" size={15} />
                Đã thanh toán {formatShortDateTime(bookingCompletedAt)}
              </div>
              <p className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', margin: 'var(--sp-2) 0' }}>
                {formatVnd(agreedAmount)}
              </p>
              <p style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                {bookingPaymentMethod === 'FEE_ONLY_ESCROW'
                  ? `${taskerName} nhận trực tiếp bằng tiền mặt. Nếu có hoàn tiền, ${taskerName} trả lại toàn bộ, TaskConnect không hoàn phí.`
                  : `${taskerName} đã nhận ${formatVnd(splitRefundShare(agreedAmount, bookingPaymentMethod).taskerShare)} sau phí. Nếu có hoàn tiền, ${taskerName} trả phần của mình, TaskConnect hoàn phần phí tương ứng.`}
              </p>
              {bankAccounts && bankAccounts.length > 0 && (() => {
                const account = bankAccounts.find((a) => a.id === complaint.refundBankAccountId)
                return account ? (
                  <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', paddingTop: 'var(--sp-3)' }}>
                    {!changingBank && (
                      <div className="flex items-center gap-3">
                        <span
                          style={{
                            width: 36,
                            height: 36,
                            flex: 'none',
                            borderRadius: 'var(--r-md)',
                            background: 'var(--brand-tint)',
                            color: 'var(--teal-700)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="landmark" size={18} />
                        </span>
                        <span className="flex flex-col" style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Nhận hoàn tiền vào</span>
                          <span style={{ fontWeight: 'var(--fw-bold)', color: 'var(--text-heading)', fontSize: 'var(--fs-sm)' }}>
                            {bankNameByBin(account.bankBin)} {account.maskedAccountNumber}
                          </span>
                        </span>
                        {isPoster && (
                          <button
                            className="tc-link-btn"
                            type="button"
                            onClick={() => setChangingBank(true)}
                            disabled={actionBusy}
                            style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-link)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline', textUnderlineOffset: 3 }}
                          >
                            Đổi
                          </button>
                        )}
                      </div>
                    )}
                    {changingBank && (
                      <div className="flex flex-col gap-2">
                        {bankAccounts.map((b) => (
                          <div
                            key={b.id}
                            onClick={() => handleChangeBankAccount(b.id)}
                            style={{
                              cursor: 'pointer',
                              border: `var(--bw) solid ${b.id === complaint.refundBankAccountId ? 'var(--brand)' : 'var(--border)'}`,
                              background: b.id === complaint.refundBankAccountId ? 'var(--brand-tint)' : 'var(--surface-card)',
                              borderRadius: 'var(--r-md)',
                              padding: 'var(--sp-2) var(--sp-3)',
                              fontSize: 'var(--fs-sm)',
                            }}
                          >
                            {bankNameByBin(b.bankBin)} {b.maskedAccountNumber}
                          </div>
                        ))}
                        <button
                          className="tc-link-btn"
                          type="button"
                          onClick={() => setChangingBank(false)}
                          style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-link)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, alignSelf: 'flex-start' }}
                        >
                          Huỷ
                        </button>
                      </div>
                    )}
                  </div>
                ) : null
              })()}
            </Card>
          )}

          {complaint.negotiationExpiresAt && isNegotiating && (
            <Card padding="var(--sp-5)">
              <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>HẠN THƯƠNG LƯỢNG</div>
              <p className="tc-num" style={{ fontSize: 'var(--fs-lg)', fontWeight: 'var(--fw-black)', margin: '0 0 var(--sp-2)' }}>
                {formatDurationUntil(complaint.negotiationExpiresAt)}
              </p>
              <p style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                Đến {formatChatTime(complaint.negotiationExpiresAt)}. Nếu hai bên chưa thống nhất, hồ sơ tự chuyển sang phòng phân xử có Admin tham gia. Admin ra phán quyết trong 24 giờ.
              </p>
              <Button
                variant="secondary"
                icon="gavel"
                disabled={actionBusy}
                onClick={handleRequestArbitration}
                block
              >
                Mời Admin phân xử ngay
              </Button>
            </Card>
          )}

          {isArbitration && (
            <Card padding="var(--sp-5)">
              <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>TRONG PHÒNG</div>
              <div className="flex flex-col gap-3">
                <RoomMemberRow name={posterName} role="Người đăng việc" />
                <RoomMemberRow name={taskerName} role="Tasker" />
                {adminProfile && <RoomMemberRow name={adminProfile.fullName ?? 'Admin'} role="Admin phân xử" isAdmin />}
              </div>
            </Card>
          )}

          {isArbitration && proposalMessages.length > 0 && (
            <Card padding="var(--sp-5)">
              <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>KẾT QUẢ THƯƠNG LƯỢNG</div>
              <div className="flex flex-col gap-2" style={{ fontSize: 'var(--fs-sm)' }}>
                {proposalMessages.map((p) => {
                  const proposerName = p.senderAccountId === complaint.posterId ? posterName : taskerName
                  const redo = p.isRedoOffer
                  // De xuat lam lai da duoc chap thuan, nhung sau do Poster lai tu choi ket qua lam
                  // lai (khieu nai mo lai) - "Da chap thuan" khong con dung nua, hien "Da tu choi lam
                  // lai" cho dung voi thuc te (phan biet voi Tasker tro han qua reworkFailReason).
                  const rejectedAfterAccept = redo && p.proposalStatus === 'ACCEPTED' && complaint.isReopened
                    && complaint.reworkFailReason !== 'TASKER_MISSED_DEADLINE'
                  const statusLabel = rejectedAfterAccept ? 'Đã từ chối làm lại' : PROPOSAL_STATUS_LABEL[p.proposalStatus ?? 'PENDING']
                  return (
                    <div key={p.id} className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-muted)' }}>{proposerName}</span>
                      <span style={{ fontWeight: 'var(--fw-medium)' }}>
                        {redo ? 'Yêu cầu làm lại' : formatVnd(p.proposalAmount ?? 0)} · {statusLabel}
                      </span>
                    </div>
                  )
                })}
              </div>
              <button
                className="tc-link-btn"
                type="button"
                onClick={() => listRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-link)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              >
                Xem lại thương lượng
              </button>
            </Card>
          )}

          {!isOpen && isPoster && bookingTaskId && bookingCompletedAt && (
            <Card padding="var(--sp-5)">
              <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>TIẾP THEO</div>
              <Button variant="secondary" icon="star" block onClick={() => navigate(`/viec-cua-toi/${bookingTaskId}`)}>
                Đánh giá {taskerName}
              </Button>
              <p style={{ margin: 'var(--sp-3) 0 0', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Kết quả là quyết định cuối cùng trên TaskConnect.
              </p>
            </Card>
          )}

          <Card padding="var(--sp-5)">
            <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>HỒ SƠ</div>
            <div className="flex flex-col gap-2" style={{ fontSize: 'var(--fs-sm)' }}>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Người khiếu nại</span>
                <span style={{ fontWeight: 'var(--fw-medium)' }}>{isPoster ? 'Bạn' : (counterpart?.fullName ?? '—')}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Bị khiếu nại</span>
                <span style={{ fontWeight: 'var(--fw-medium)' }}>{isPoster ? (counterpart?.fullName ?? '—') : 'Bạn'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Gửi lúc</span>
                <span style={{ fontWeight: 'var(--fw-medium)' }}>{formatChatTime(complaint.createdAt)}</span>
              </div>
              <div className="flex flex-col gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Bằng chứng</span>
                {allAttachments.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--sp-2)' }}>
                    {allAttachments.map((a) => (
                      a.fileType === 'VIDEO'
                        ? <video key={a.id} src={a.fileUrl} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--r-sm)' }} />
                        : (
                          <a key={a.id} href={a.fileUrl} target="_blank" rel="noreferrer">
                            <img src={a.fileUrl} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--r-sm)' }} />
                          </a>
                        )
                    ))}
                  </div>
                ) : (
                  <span style={{ fontWeight: 'var(--fw-medium)' }}>—</span>
                )}
              </div>
              {bankAccounts && bankAccounts.length > 0 && (() => {
                const account = bankAccounts.find((a) => a.id === complaint.refundBankAccountId)
                return account ? (
                  <div className="flex justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>Nhận hoàn vào</span>
                    <span style={{ fontWeight: 'var(--fw-medium)' }}>{bankNameByBin(account.bankBin)} {account.maskedAccountNumber}</span>
                  </div>
                ) : null
              })()}
            </div>
            {isPoster && isOpen && (
              <Button
                variant="danger"
                size="sm"
                icon="undo-2"
                block
                onClick={() => setWithdrawConfirmOpen(true)}
                disabled={actionBusy}
                style={{ marginTop: 'var(--sp-3)' }}
              >
                Rút khiếu nại
              </Button>
            )}
          </Card>
        </div>
      </div>

      {proposeOpen && (
        <DialogViewport>
          <Dialog title="Đề xuất giải quyết" subtitle="Đề xuất này gửi ngay cho đối phương trong thread này" onClose={() => setProposeOpen(false)}>
            <div className="flex flex-col gap-4">
              <div className="flex gap-2 flex-wrap" role="group">
                {PROPOSE_OUTCOMES.map((o) => (
                  <button
                    className="tc-press"
                    key={o}
                    type="button"
                    onClick={() => setProposeOutcome(o)}
                    disabled={actionBusy}
                    style={{
                      borderRadius: 'var(--r-pill)',
                      border: `var(--bw) solid ${proposeOutcome === o ? 'var(--brand)' : 'var(--border)'}`,
                      background: proposeOutcome === o ? 'var(--brand-tint)' : 'var(--surface-card)',
                      color: proposeOutcome === o ? 'var(--brand-strong)' : 'var(--text-body)',
                      fontWeight: proposeOutcome === o ? 'var(--fw-bold)' : 'var(--fw-medium)',
                      padding: 'var(--sp-2) var(--sp-4)',
                      fontSize: 'var(--fs-sm)',
                      cursor: 'pointer',
                    }}
                  >
                    {COMPLAINT_OUTCOME_LABEL[o]}
                  </button>
                ))}
              </div>

              {proposeOutcome === 'PARTIAL_REFUND' && (
                <Card tone="sunken" padding="var(--sp-4)">
                  <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>Số tiền đề xuất hoàn</div>
                  <div className="flex gap-2 flex-wrap items-center" style={{ marginBottom: 'var(--sp-2)' }}>
                    {PERCENT_QUICK_PICKS.map((pct) => {
                      const amt = proposeAmountCap != null ? Math.round((proposeAmountCap * pct) / 100) : null
                      const picked = amt != null && proposeAmountValue === amt && proposeAmount !== ''
                      return (
                        <button
                          className="tc-press"
                          key={pct}
                          type="button"
                          disabled={actionBusy || amt == null}
                          onClick={() => amt != null && setProposeAmount(String(amt))}
                          style={{
                            borderRadius: 'var(--r-pill)',
                            border: `var(--bw) solid ${picked ? 'var(--brand)' : 'var(--border)'}`,
                            background: picked ? 'var(--brand)' : 'var(--surface-card)',
                            color: picked ? 'var(--text-on-brand)' : 'var(--text-body)',
                            fontWeight: 'var(--fw-bold)',
                            padding: 'var(--sp-2) var(--sp-3)',
                            fontSize: 'var(--fs-sm)',
                            cursor: amt == null ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {pct}%
                        </button>
                      )
                    })}
                    <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>hoặc</span>
                    <div style={{ width: 160 }}>
                      <Input icon="banknote" numeric placeholder="0" value={proposeAmount} onChange={(e) => setProposeAmount(e.target.value.replace(/\D/g, ''))} disabled={actionBusy} />
                    </div>
                  </div>
                  {proposeAmountCap != null ? (
                    <p style={{ margin: '0 0 var(--sp-2)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Tối đa {formatVnd(proposeAmountCap)}</p>
                  ) : (
                    <p style={{ margin: '0 0 var(--sp-2)', fontSize: 'var(--fs-xs)', color: 'var(--danger)' }}>Chưa xác định được số tiền đã thanh toán của booking này, chưa thể đề xuất hoàn một phần.</p>
                  )}
                  {proposeAmountValue > 0 && (
                    <p style={{ margin: 'var(--sp-3) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                      Nếu được chấp thuận: {taskerName} trả {formatVnd(splitRefundShare(proposeAmountValue, bookingPaymentMethod).taskerShare)}, TaskConnect hoàn {formatVnd(splitRefundShare(proposeAmountValue, bookingPaymentMethod).platformShare)} phí.
                    </p>
                  )}
                </Card>
              )}
              {proposeOutcome === 'FULL_REFUND' && (
                <Card tone="sunken" padding="var(--sp-4)">
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
                    {proposeAmountCap != null
                      ? <>Bạn sẽ đề xuất hoàn toàn bộ {formatVnd(proposeAmountCap)}. {taskerName} trả {formatVnd(splitRefundShare(proposeAmountCap, bookingPaymentMethod).taskerShare)}, TaskConnect hoàn {formatVnd(splitRefundShare(proposeAmountCap, bookingPaymentMethod).platformShare)} phí.</>
                      : 'Chưa xác định được số tiền đã thanh toán của booking này.'}
                  </p>
                </Card>
              )}
              {proposeOutcome === 'REDO_NO_REFUND' && (
                <Card tone="sunken" padding="var(--sp-4)">
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
                    Không yêu cầu hoàn tiền — liệt kê hạng mục cần làm lại ở ô bên dưới, mỗi hạng mục 1 dòng.
                  </p>
                </Card>
              )}

              {proposeOutcome === 'REDO_NO_REFUND' && (
                <>
                  <Field label="Hạng mục cần làm lại" required>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Nhập hạng mục rồi bấm +"
                        value={proposeReworkItemDraft}
                        onChange={(e) => setProposeReworkItemDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && proposeReworkItemDraft.trim()) {
                            e.preventDefault()
                            setProposeReworkItems((prev) => [...prev, proposeReworkItemDraft.trim()])
                            setProposeReworkItemDraft('')
                          }
                        }}
                        disabled={actionBusy}
                        style={{ flex: 1 }}
                      />
                      <IconButton
                        icon="plus"
                        label="Thêm hạng mục"
                        title="Thêm hạng mục"
                        disabled={actionBusy || !proposeReworkItemDraft.trim()}
                        onClick={() => {
                          setProposeReworkItems((prev) => [...prev, proposeReworkItemDraft.trim()])
                          setProposeReworkItemDraft('')
                        }}
                      />
                    </div>
                    {proposeReworkItems.length > 0 && (
                      <div className="flex flex-col gap-2" style={{ marginTop: 'var(--sp-3)' }}>
                        {proposeReworkItems.map((item, i) => (
                          <ReworkItemRow
                            key={i}
                            index={i}
                            label={item}
                            disabled={actionBusy}
                            onRemove={() => setProposeReworkItems((prev) => prev.filter((_, idx) => idx !== i))}
                          />
                        ))}
                      </div>
                    )}
                  </Field>
                  <Field label="Ngày làm" required={false}>
                    <Input type="date" value={proposeReworkDate} onChange={(e) => setProposeReworkDate(e.target.value)} disabled={actionBusy} />
                  </Field>
                </>
              )}

              {proposeOutcome !== 'REDO_NO_REFUND' && (
                <Field label="Lời nhắn" required={false}>
                  <Textarea rows={3} value={proposeNote} onChange={(e) => setProposeNote(e.target.value)} disabled={actionBusy} />
                </Field>
              )}
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => setProposeOpen(false)} disabled={actionBusy}>Huỷ</Button>
                <Button variant="money" icon="hand-coins" disabled={actionBusy || !canSubmitPropose} onClick={submitPropose}>
                  {actionBusy ? 'Đang gửi…' : 'Gửi đề xuất'}
                </Button>
              </div>
            </div>
          </Dialog>
        </DialogViewport>
      )}

      {withdrawConfirmOpen && (
        <DialogViewport>
          <Dialog
            title="Rút khiếu nại này?"
            subtitle="Khiếu nại sẽ đóng lại và bạn không thể mở lại cho cùng booking này."
            onClose={() => setWithdrawConfirmOpen(false)}
            footer={(
              <>
                <Button variant="secondary" style={{ flex: 1 }} onClick={() => setWithdrawConfirmOpen(false)} disabled={actionBusy}>Đóng</Button>
                <Button variant="danger" style={{ flex: 1 }} disabled={actionBusy} onClick={handleWithdraw}>
                  {actionBusy ? 'Đang rút…' : 'Rút khiếu nại'}
                </Button>
              </>
            )}
          />
        </DialogViewport>
      )}

      {rejectReworkOpen && (
        <DialogViewport>
          <Dialog
            title="Yêu cầu hoàn tiền"
            subtitle="Kết quả làm lại chưa đạt yêu cầu. Khiếu nại sẽ mở lại để Admin phân xử lần cuối."
            onClose={() => { setRejectReworkOpen(false); setRejectReworkReason('') }}
            footer={(
              <>
                <Button variant="secondary" style={{ flex: 1 }} onClick={() => { setRejectReworkOpen(false); setRejectReworkReason('') }} disabled={actionBusy}>
                  Đóng
                </Button>
                <Button variant="danger" style={{ flex: 1 }} disabled={actionBusy || !rejectReworkReason.trim()} onClick={handleRejectRework}>
                  {actionBusy ? 'Đang gửi…' : 'Mở lại khiếu nại'}
                </Button>
              </>
            )}
          >
            <Field label="Lý do chưa đạt" required>
              <Textarea
                rows={4}
                value={rejectReworkReason}
                onChange={(e) => setRejectReworkReason(e.target.value)}
                disabled={actionBusy}
                placeholder="Mô tả cụ thể phần nào vẫn chưa đạt yêu cầu…"
              />
            </Field>
          </Dialog>
        </DialogViewport>
      )}

      {evidenceTarget && (
        <DialogViewport>
          <Dialog title="Bổ sung bằng chứng" subtitle="Ảnh hoặc video gửi cho Admin xem xét" onClose={() => { setEvidenceTarget(null); setEvidenceFiles([]) }}>
            <div className="flex flex-col gap-4">
              <EvidenceUploader files={evidenceFiles} onChange={setEvidenceFiles} disabled={actionBusy} />
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => { setEvidenceTarget(null); setEvidenceFiles([]) }} disabled={actionBusy}>Huỷ</Button>
                <Button icon="upload" disabled={actionBusy || evidenceFiles.length === 0} onClick={handleSendEvidence}>
                  {actionBusy ? 'Đang gửi…' : 'Gửi bằng chứng'}
                </Button>
              </div>
            </div>
          </Dialog>
        </DialogViewport>
      )}

      {attachDialogOpen && (
        <DialogViewport>
          <Dialog title="Đính kèm ảnh/video" subtitle="Chọn tệp để gửi kèm tin nhắn" onClose={() => { setAttachDialogOpen(false); setAttachFiles([]) }}>
            <div className="flex flex-col gap-4">
              <EvidenceUploader files={attachFiles} onChange={setAttachFiles} disabled={actionBusy} />
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => { setAttachDialogOpen(false); setAttachFiles([]) }} disabled={actionBusy}>Huỷ</Button>
                <Button icon="upload" disabled={actionBusy || attachFiles.length === 0} onClick={handleSendAttachments}>
                  {actionBusy ? 'Đang gửi…' : 'Gửi'}
                </Button>
              </div>
            </div>
          </Dialog>
        </DialogViewport>
      )}
    </AppShell>
  )
}

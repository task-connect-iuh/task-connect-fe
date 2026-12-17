import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { CounterpartAvatarButton } from '../../../features/profile/CounterpartProfileDialog.tsx'
import { useTaskerFits } from '../../../features/profile/useTaskerFits.ts'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { QuickAmountChips } from '../../../components/QuickAmountChips.tsx'
import { JobLifecycleTracker } from '../../../features/tasks/components/JobLifecycleTracker.tsx'
import { Textarea } from '@ds/components/forms/Textarea'
import { AppShell } from '../../../components/AppShell.tsx'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { ImageLightbox } from '../../booking/components/ImageLightbox.tsx'
import {
  checkCandidateSelectable, confirmApplication, getExtraCostSummary, getTask, getTaskApplicants, markApplicantsViewed, markTaskViewed,
  rejectApplication, revokeInvite,
} from '../../../api/tasks.ts'
import type {
  CancellationReason, ExtraCostMoneySummaryResponse, PaymentMethod, TaskApplicationResponse, TaskApplicationStatus, TaskResponse,
} from '../../../api/tasks.ts'
import { acceptPriceProposal, createPriceProposal, getMessages, rejectPriceProposal } from '../../../api/chat.ts'
import { getPublicProfile } from '../../../api/users.ts'
import type { PublicProfileResponse } from '../../../api/users.ts'
import type { NotificationType } from '../../../api/notifications.ts'
import { ApiError } from '../../../api/client.ts'
import { findComplaintByBooking } from '../../../api/complaint.ts'
import type { ComplaintSummary } from '../../../api/complaint.ts'
import { useNotificationStore } from '../../../stores/useNotificationStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { LOCATION_TYPE_LABELS } from '../../../utils/locationType.ts'
import { SUPPLIES_STATUS_LABELS } from '../../../utils/suppliesStatus.ts'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, formatThousandVnd } from '../../../utils/taskForm.ts'
import { useImageLightbox } from '../../../utils/useImageLightbox.ts'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { formatVnd } from '../../../features/chat/chatFormat.ts'
import { PriceHistoryPanel } from '../../../features/chat/components/PriceHistoryPanel.tsx'
import { CancelTaskDialog } from '../../../features/tasks/components/CancelTaskDialog.tsx'
import { EditTaskDialog } from '../../../features/tasks/components/EditTaskDialog.tsx'
import { PostAssignmentFlow } from '../../../features/tasks/components/PostAssignmentFlow.tsx'
import { isTaskOverdue, overdueNoticeText, useTaskTimingParams } from '../../../features/tasks/taskTiming.ts'
import { UrgentBadge } from '../../../features/tasks/UrgentBadge.tsx'
import {
  CATEGORY_ICON_BY_NAME, formatBudget, formatDateTime, formatWeekdayTime, isPosterEditable, lifecycleStepFor,
  TASK_STATUS_LABEL, TASK_STATUS_TONE,
} from './MyTasksPage.tsx'
import {
  ApplicantNotificationBanner, applicantAttentionTier, CANDIDATE_STATUS_LABEL, CANDIDATE_STATUS_TONE,
  CandidateCard, ConfirmDialog, isCandidateEnded,
} from './TaskCandidatesPage.tsx'

/**
 * Header co the bam de dong/mo 1 khoi ung vien ("Ung vien" hoac "Dang hoi them") - dung chung
 * cho ca 2 khoi thay vi lap JSX 2 lan. Chevron doi huong (xuong/phai) theo trang thai dong/mo,
 * subtitle (vd "2 tu ung tuyen · 1 nhan loi moi cua ban") la tuy chon, an han khi null.
 */
function CandidateSectionHeader({
  title, count, subtitle, open, onToggle,
}: { title: string; count: number; subtitle?: string | null; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="tc-collapse-header flex items-center gap-2 flex-wrap"
      style={{
        width: '100%', textAlign: 'left', border: 'none', borderRadius: 'var(--r-md)',
        padding: 'var(--sp-2)', margin: 'calc(var(--sp-2) * -1) 0', cursor: 'pointer',
      }}
    >
      <Icon
        name="chevron-down"
        size={18}
        style={{
          transition: 'transform var(--dur-fast) var(--ease)',
          transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
          flexShrink: 0,
          color: 'var(--text-muted)',
        }}
      />
      <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0 }}>{title} ({count})</h2>
      {subtitle && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{subtitle}</span>}
    </button>
  )
}

interface ProposePriceDialogProps {
  taskerName: string | null
  busy: boolean
  onClose: () => void
  onSubmit: (amount: number, note: string) => void
}

/**
 * Modal "De xuat gia" mo thang tu CandidateCard tren trang chi tiet cong viec cua Poster (them
 * 2026-10-11, yeu cau nguoi dung: bam "Đề xuất giá" phai o lai giao dien nay, khong nhay qua
 * chat) - cung quy uoc nhap (nghin dong) va goi thang createPriceProposal() voi ProposeDialog
 * ben PriceNegotiationPanel.tsx (Tasker), chi doi nhan hien thi tu "posterName" sang "taskerName"
 * vi o day nguoi xem la Poster, doi tac la Tasker.
 */
function ProposePriceDialog({ taskerName, busy, onClose, onSubmit }: ProposePriceDialogProps) {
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
      <Dialog title="Đề xuất giá" subtitle={`Đề xuất này hiện ngay cho ${taskerName ?? 'Tasker'} và vào lịch sử giá của việc`} onClose={onClose}>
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
          <Field label="Lời nhắn" hint="Giải thích lý do mức giá này, Tasker sẽ thấy ngay.">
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

/**
 * Trang "Chi tiet cong viec" cho Poster (/viec-cua-toi/:taskId) - theo mau tham khao
 * "chi-tiet-cong-viec" (2026-10-05), thay cho TaskDetailDialog + TaskCandidatesPage rieng le:
 * mot trang duy nhat, noi dung chinh doi theo task.status thuc (khong bia them giai doan con
 * nao khong co trong TaskStatus) -
 *   OPEN: danh sach ung vien + chot gia (y nguyen CandidateCard/ConfirmDialog cua
 *     TaskCandidatesPage.tsx, chi chuyen vao day thay vi 1 trang rieng).
 *   ASSIGNED/COMPLETED/CLOSED: PostAssignmentFlow (mo phong lam viec -> nghiem thu -> giai ngan
 *     -> danh gia, xem Javadoc file do - khong co backend thuc cho doan nay).
 *   CANCELLED/REJECTED: the thong bao ket thuc, kem ly do tu choi cua Admin neu co.
 * TaskCandidatesPage.tsx (/viec-cua-toi/:taskId/ung-vien) va TaskDetailDialog (trong
 * MyTasksPage.tsx) VAN GIU NGUYEN, khong xoa - chi khong con duoc link toi tu TaskRow nua.
 */
// Cac loai push WebSocket (xem useAppShellSocket.ts) khien noi dung trang nay thay doi trong luc
// Poster dang mo san - xem useEffect doc lastNotificationPush ben duoi (them 2026-10-17, audit
// toan bo "realtime khi dang mo chi tiet viec" theo yeu cau nguoi dung). Trang nay hien CUNG 1
// danh sach ung vien voi TaskCandidatesPage.tsx (xem Javadoc class tren) nen can CUNG 1 tap loai
// anh huong danh sach do (TASK_APPLICATION_CREATED/TASK_TIME_RECONFIRMED/TASK_APPLICATION_WITHDRAWN),
// cong them TASK_REJECTED_BY_ADMIN (da co tu truoc, rieng cho trang nay vi chi Poster moi vao duoc).
// ESCROW_PAYMENT_EXPIRED them 2026-11-14 cung ly do voi TaskCandidatesPage.tsx (xem comment ben do).
const REALTIME_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_APPLICATION_CREATED', 'TASK_TIME_RECONFIRMED', 'TASK_APPLICATION_WITHDRAWN', 'TASK_REJECTED_BY_ADMIN',
  'ESCROW_PAYMENT_EXPIRED',
  // Tasker vua tra loi loi moi cua chinh Poster (2026-11-16) - don doi INVITED -> PENDING/
  // DECLINED nen nhom "Da moi"/"Ung vien" phai tu xep lai ma khong can tai lai trang.
  'TASK_INVITE_ACCEPTED', 'TASK_INVITE_DECLINED',
])

// Cac trang thai thuoc rieng vong doi "loi moi Poster gui" - don o 1 trong 4 trang thai nay hien
// o khoi "Da moi", KHONG tinh vao so ung vien (xem memo invitesSent). INVITED = dang cho Tasker
// tra loi; 3 gia tri con lai la loi moi da dong (Tasker tu choi / het han / Poster thu hoi).
const INVITE_LIFECYCLE_STATUSES: TaskApplicationStatus[] = [
  'INVITED', 'DECLINED', 'INVITE_EXPIRED', 'INVITE_REVOKED',
]

/**
 * Mot dong trong khoi "Da moi" cho loi moi DA DONG (DECLINED/INVITE_EXPIRED/INVITE_REVOKED) - the
 * gon, lam toi, chi con ten + nhan trang thai + gio moi, de Poster biet da tung moi ai (tranh moi
 * lai nguoi vua tu choi) ma khong chiem cho cua nhung nguoi dang that su can quyet dinh.
 * SUA 2026-11-16 (yeu cau nguoi dung): loi moi CON DANG CHO (INVITED) khong dung dong nay nua ma
 * ve bang CandidateCard day du - Poster can thuong luong gia va thay nut "Chon nguoi nay" ngay tai
 * trang nay giong phia Tasker, thay vi phai vao khung chat.
 */
function ClosedInviteRow({ invite }: { invite: TaskApplicationResponse }) {
  return (
    <Card
      tone="sunken"
      padding="var(--sp-4) var(--sp-5)"
      style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)' }}
    >
      <Avatar name={invite.taskerName ?? 'Tasker'} src={invite.taskerAvatarUrl ?? undefined} size={44} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="flex items-center gap-2 flex-wrap">
          <strong style={{ fontSize: 'var(--fs-body)' }}>{invite.taskerName ?? 'Tasker'}</strong>
          <Badge tone={CANDIDATE_STATUS_TONE[invite.status]}>{CANDIDATE_STATUS_LABEL[invite.status]}</Badge>
        </div>
        <div style={{ marginTop: 4, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
          Đã mời lúc {formatDateTime(invite.createdAt)}
        </div>
      </div>
    </Card>
  )
}

/**
 * Noi dung the "VIEC DA HUY" cho Poster khi booking DA TUNG duoc chon (co cancelledWinner, V152,
 * 2026-12-17) - phan biet voi nhanh "huy truoc khi chon tasker" (cancelledWinner null) van giu
 * nguyen copy cu ben duoi. ESCROW_PAYMENT_EXPIRED khong roi vao day (Task van O lai OPEN, khong
 * CANCELLED - xem resolveTargetPath() ben notificationDisplay.ts) nen khong can nhanh rieng.
 */
const CANCELLED_BOOKING_COPY: Record<CancellationReason, { label: string; detail: string }> = {
  POSTER_CANCELLED: { label: 'Bạn huỷ lịch hẹn', detail: 'Bạn đã huỷ lịch hẹn này trước giờ hẹn.' },
  TASKER_NO_SHOW: {
    label: 'Bạn huỷ vì Tasker không đến',
    detail: 'Đã quá giờ hẹn mà Tasker không đến nơi nên bạn đã huỷ lịch hẹn này. Tasker đã bị ghi nhận vi phạm.',
  },
  TASKER_CANCELLED_MID_JOB: {
    label: 'Tasker tự huỷ',
    detail: 'Tasker đã tự huỷ việc này khi đang thực hiện. Tasker đã bị ghi nhận vi phạm.',
  },
  ESCROW_PAYMENT_EXPIRED: { label: 'Quá hạn thanh toán', detail: 'Lịch hẹn này đã bị huỷ vì quá hạn chuyển khoản giữ tiền.' },
}

export function TaskDetailPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const navigate = useNavigate()
  const { graceHours } = useTaskTimingParams()
  const lightbox = useImageLightbox()
  const [task, setTask] = useState<TaskResponse | null>(null)
  const [candidates, setCandidates] = useState<TaskApplicationResponse[] | null>(null)
  // Do khop ky nang cua tung ung vien voi viec nay (1 lan goi), hien o thanh "N% khop ky nang" tren the ung vien.
  const fits = useTaskerFits(taskId, candidates?.map((c) => c.taskerId))
  const [loadError, setLoadError] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<TaskApplicationResponse | null>(null)
  const [historyApplicationId, setHistoryApplicationId] = useState<string | null>(null)
  // Ung vien dang mo modal "De xuat gia" tu CandidateCard (them 2026-10-11, yeu cau nguoi dung) -
  // null = dong. Doc lap voi processingId vi dialog co form rieng (amount/note), can giu mo
  // trong luc nguoi dung go, khac voi cac hanh dong 1-click khac.
  const [proposeTarget, setProposeTarget] = useState<TaskApplicationResponse | null>(null)
  const [proposing, setProposing] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  // Dong/mo doc lap 3 khoi "Ung vien", "Dang hoi them" va "Da rut & tu choi" (yeu cau nguoi
  // dung 2026-10-06, mo rong 2026-10-16) - "Ung vien"/"Dang hoi them" mac dinh mo nhu truoc,
  // rieng "Da rut & tu choi" mac dinh DONG (yeu cau nguoi dung) vi la cac ung vien khong con
  // hoat dong, khong can chu y ngay.
  const [candidatesOpen, setCandidatesOpen] = useState(true)
  const [inquiringOpen, setInquiringOpen] = useState(true)
  const [withdrawnOpen, setWithdrawnOpen] = useState(false)
  // Khoi "Da moi" (them 2026-11-16) - loi moi Poster da gui, mac dinh MO vi day la noi duy nhat
  // Poster theo doi/thu hoi loi moi dang cho phan hoi (truoc dot nay luong moi khong co giao dien
  // nao sau khi bam "Mời làm việc này").
  const [invitesOpen, setInvitesOpen] = useState(true)
  // Dong/mo khoi "Nguoi tung quan tam" o man CANCELLED/REJECTED (them 2026-10-11, yeu cau nguoi
  // dung, tham khao hinh mau "chi tiet cong viec khi huy/bi tu choi") - mac dinh dong (chi xem lai
  // khi can, khac candidatesOpen/inquiringOpen vi day la man "da ket thuc", khong con gi can xu ly
  // ngay nen khong uu tien mo san.
  const [interestedOpen, setInterestedOpen] = useState(false)
  // Buoc mo phong hien tai cua PostAssignmentFlow (ASSIGNED/COMPLETED/CLOSED) - ghi de
  // lifecycleStepFor(task.status) de LifecycleTracker o header khong dung im trong khi noi dung
  // ben duoi da chuyen sang giai doan khac, xem PostAssignmentFlow.onStageChange.
  const [mockStep, setMockStep] = useState<number | null>(null)
  // Tong chi phi (gia da chot + phat sinh da duyet + con phai tra them) cho the "Tong ban phai
  // tra" o sidebar (yeu cau nguoi dung 2026-10-06, theo mau tham khao) - fetch RIENG o day thay vi
  // doc tu PostAssignmentFlow (component do giu nguyen, khong chia se state ra ngoai) nen co the
  // lech nhe voi ban sao ben trong PostAssignmentFlow ngay sau khi Poster duyet/tu choi/nap them
  // chi phi phat sinh, toi lan tai trang ke tiep moi dong bo lai - danh doi da duoc nguoi dung
  // chap nhan truoc khi lam.
  const [extraCostSummary, setExtraCostSummary] = useState<ExtraCostMoneySummaryResponse | null>(null)
  // Ho so cong khai cua Tasker da duoc chon (so dien thoai - khong co san tren
  // TaskApplicationResponse, phai goi rieng GET /users/{accountId}) cho the "Tasker nhan viec".
  const [winnerProfile, setWinnerProfile] = useState<PublicProfileResponse | null>(null)
  const [bookingComplaint, setBookingComplaint] = useState<ComplaintSummary | null>(null)
  useLockBodyScroll(infoOpen)

  const refresh = () => {
    if (!taskId) return
    Promise.all([getTask(taskId), getTaskApplicants(taskId)])
      .then(([taskResponse, applicants]) => { setTask(taskResponse); setCandidates(applicants) })
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được công việc.'))
  }
  useEffect(refresh, [taskId])

  // Co thay doi anh huong task/danh sach ung vien trong luc Poster dang mo san trang chi tiet nay
  // (WebSocket, xem useAppShellSocket.ts) - tu lam moi, khong bat Poster phai F5 (quyet dinh
  // nguoi dung "man hinh dang mo tu cap nhat", cung co che voi TaskCandidatesPage.tsx/
  // TaskerJobDetailPage.tsx, xem docs/adr/ADR-005, yeu cau nguoi dung 2026-10-17). Xem
  // REALTIME_REFRESH_TYPES o dau file.
  const lastNotificationPush = useNotificationStore((state) => state.lastPush)
  useEffect(() => {
    if (lastNotificationPush && REALTIME_REFRESH_TYPES.has(lastNotificationPush.type) && lastNotificationPush.taskId === taskId) {
      refresh()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastNotificationPush])

  // Poster vua mo trang nay - danh dau da tung xem (2026-10-10, yeu cau nguoi dung), lam dong
  // thong bao "can xu ly" cua task nay tren the "Viec cua toi" het dam/dau cham o lan xem tiep
  // theo. Khac markApplicantsViewed (goi luc ROI trang, tranh xoa som banner "moi"): co nay goi
  // ngay luc MO trang vi ban than hanh dong "mo trang chi tiet" la dieu kien "da xem", khong co
  // rui ro xoa mat thong bao truoc khi Poster kip thay - vo hai neu StrictMode goi 2 lan (upsert).
  useEffect(() => {
    if (!taskId) return
    markTaskViewed(taskId).catch(() => { /* lan vao sau se thu lai */ })
  }, [taskId])

  useEffect(() => {
    if (!task?.winningApplicationId) { setExtraCostSummary(null); return }
    getExtraCostSummary(task.winningApplicationId).then(setExtraCostSummary).catch(() => setExtraCostSummary(null))
  }, [task?.winningApplicationId])

  // Poster roi trang nay (chuyen route/unmount) -> danh dau da xem danh sach ung vien, lam cac
  // banner "moi"/"vua rut" het hien o lan vao lai (yeu cau nguoi dung 2026-10-06). Goi vo dieu
  // kien theo taskId (khong loc theo task.status - gia tri do co the da cu trong closure cua
  // cleanup, va goi thua cho task khong con OPEN cung vo hai vi khong con the ung vien nao hien
  // banner nua). Fire-and-forget, bo qua loi - khong chan unmount, khong anh huong luong chinh.
  //
  // Phai doi qua 1 macrotask (setTimeout) roi moi goi, KHONG goi thang trong cleanup (bao cao
  // nguoi dung 2026-10-09, da tai hien bang Playwright: StrictMode mo/dong/mo lai component ngay
  // luc mount dau tien o dev - cleanup nay chay NGAY SAU khi mount, truoc khi Poster thuc su roi
  // trang, danh dau da xem qua som va xoa mat banner "Moi" cua chinh lan xem dau tien do. Cung
  // mau voi AuthBootstrap.tsx (startedRef) nhung nguoc huong: o day can HUY lenh danh dau "gia"
  // do StrictMode tao ra (pendingRef khac null -> clearTimeout) truoc khi dang ky 1 lenh moi,
  // chi lenh nao con song sau khi khong co lan mount lai nao tiep theo (tuc unmount THAT) moi
  // thuc su chay.
  const pendingMarkViewedRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!taskId) return
    if (pendingMarkViewedRef.current != null) {
      clearTimeout(pendingMarkViewedRef.current)
      pendingMarkViewedRef.current = null
    }
    return () => {
      pendingMarkViewedRef.current = setTimeout(() => {
        pendingMarkViewedRef.current = null
        markApplicantsViewed(taskId).catch(() => { /* lan vao sau se thu lai */ })
      }, 0)
    }
  }, [taskId])

  const handleReject = (candidate: TaskApplicationResponse) => {
    if (!taskId) return
    setProcessingId(candidate.id)
    rejectApplication(taskId, candidate.id)
      .then((updated) => {
        setCandidates((prev) => prev?.map((c) => (c.id === updated.id ? updated : c)) ?? null)
        useToastStore.getState().pushToast('success', 'Đã từ chối ứng viên này.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Từ chối thất bại, thử lại sau.'))
      .finally(() => setProcessingId(null))
  }

  /**
   * Poster tu thu hoi 1 loi moi Tasker chua phan hoi (INVITED -> INVITE_REVOKED) - BE dong luon
   * kenh chat cua loi moi do. Van moi lai duoc chinh nguoi nay sau nay (INVITE_REVOKED khong
   * thuoc BLOCKING_APPLICATION_STATUSES), nen toast noi ro de Poster khong tuong da chan vinh vien.
   */
  const handleRevokeInvite = (invite: TaskApplicationResponse) => {
    if (!taskId) return
    setProcessingId(invite.id)
    revokeInvite(taskId, invite.id)
      .then((updated) => {
        setCandidates((prev) => prev?.map((c) => (c.id === updated.id ? updated : c)) ?? null)
        useToastStore.getState().pushToast('success', 'Đã thu hồi lời mời. Bạn vẫn có thể mời lại người này sau.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Thu hồi lời mời thất bại, thử lại sau.'))
      .finally(() => setProcessingId(null))
  }

  // Duyet thang de xuat gia cua Tasker ngay tren CandidateCard, khong dieu huong qua chat (them
  // 2026-10-11, yeu cau nguoi dung, tham khao PriceNegotiationPanel ben Tasker). accept/reject
  // API doi messageId cua tin PRICE_PROPOSAL (KHAC priceHistoryId - 2 id nay lech nhau o
  // backend), ma TaskApplicationResponse khong co san nen phai goi getMessages() truoc de tim
  // tin dang PROPOSED - business rule dam bao moi luc chi co toi da 1 de xuat dang mo mot
  // channel, nen chi can tim theo messageType+proposalStatus, khong can khop them so tien.
  const runProposalAction = (
    candidate: TaskApplicationResponse,
    action: (messageId: string) => Promise<unknown>,
    successMsg: string,
  ) => {
    setProcessingId(candidate.id)
    getMessages(candidate.id)
      .then((messages) => {
        const openMessage = messages.find((m) => m.messageType === 'PRICE_PROPOSAL' && m.proposalStatus === 'PROPOSED')
        if (!openMessage) {
          useToastStore.getState().pushToast('danger', 'Không tìm được đề xuất này, tải lại trang và thử lại.')
          return
        }
        return action(openMessage.id).then(() => {
          useToastStore.getState().pushToast('success', successMsg)
          refresh()
        })
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Thao tác thất bại, thử lại sau.'))
      .finally(() => setProcessingId(null))
  }
  const handleAcceptProposal = (candidate: TaskApplicationResponse) => runProposalAction(
    candidate,
    (messageId) => acceptPriceProposal(candidate.id, messageId),
    `Đã đồng ý ${formatVnd(candidate.pendingProposalAmount ?? 0)}.`,
  )
  // Gui de xuat gia moi tu modal ProposePriceDialog (them 2026-10-11, yeu cau nguoi dung: bam
  // "Đề xuất giá" tren CandidateCard phai o lai trang nay, khong nhay qua chat) - goi thang
  // createPriceProposal(), khong can messageId vi day la TAO moi (khac accept/reject phai tham
  // chieu 1 tin da ton tai).
  const handleSubmitProposal = (amount: number, note: string) => {
    if (!proposeTarget) return
    setProposing(true)
    createPriceProposal(proposeTarget.id, amount, note || undefined)
      .then(() => {
        useToastStore.getState().pushToast('success', 'Đã gửi đề xuất giá.')
        setProposeTarget(null)
        refresh()
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi đề xuất thất bại, thử lại sau.'))
      .finally(() => setProposing(false))
  }
  const handleRejectProposal = (candidate: TaskApplicationResponse) => runProposalAction(
    candidate,
    (messageId) => rejectPriceProposal(candidate.id, messageId),
    'Đã từ chối đề xuất.',
  )

  // Kiem tra trung gio TRUOC khi mo dialog chon phuong thuc: bao toast ngay, khong mo dialog (2026-11-08).
  const handleSelectCandidate = (candidate: TaskApplicationResponse) => {
    if (!taskId) return
    setProcessingId(candidate.id)
    checkCandidateSelectable(taskId, candidate.id)
      .then(() => setConfirmTarget(candidate))
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không kiểm tra được ứng viên này, thử lại sau.'))
      .finally(() => setProcessingId(null))
  }

  const handleConfirmed = (paymentMethod: PaymentMethod) => {
    if (!taskId || !confirmTarget) return
    const applicationId = confirmTarget.id
    setProcessingId(applicationId)
    // Booking vua tao con PENDING_ESCROW (tich hop PayOS that) - dieu huong sang trang thanh
    // toan thay vi toast "da chon" roi refresh, cung sua nhu TaskCandidatesPage.tsx (xem
    // docs/PROGRESS-PAYMENT-MODULE.md Checkpoint 10 - truoc day ca 2 noi deu bo qua checkoutUrl).
    confirmApplication(taskId, applicationId, paymentMethod)
      .then(() => navigate(`/viec-cua-toi/${taskId}/thanh-toan/${applicationId}`))
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Xác nhận thất bại, thử lại sau.'))
      .finally(() => setProcessingId(null))
  }

  // "De nghi thap nhat/cao nhat" o the ngan sach (sidebar OPEN) - gia HIEN TAI cua tung ung vien
  // (da chot neu co, khong thi lay de xuat dang cho phan hoi), KHONG tinh ung vien chua co gia
  // nao (ca agreedPriceAmount lan pendingProposalAmount deu null) va ung vien da roi khoi vong doi
  // (rut/bi tu choi/het han - xem isCandidateEnded).
  const offerAmounts = useMemo(
    () => (candidates ?? [])
      .filter((c) => !isCandidateEnded(c))
      .map((c) => c.agreedPriceAmount ?? c.pendingProposalAmount)
      .filter((amount): amount is number => amount != null),
    [candidates],
  )
  const lowestOffer = offerAmounts.length > 0 ? Math.min(...offerAmounts) : null
  const highestOffer = offerAmounts.length > 0 ? Math.max(...offerAmounts) : null
  // Tach rieng "Dang hoi them" (status INQUIRING - chua ung tuyen that, chi dang chat hoi
  // truoc) va "Da rut & tu choi" (status WITHDRAWN/REJECTED - khong con hoat dong) khoi "Ung
  // vien" that su (cac status con lai) - yeu cau nguoi dung 2026-10-06, mo rong 2026-10-16: 3
  // khoi hien thi rieng, nguoi chi hoi them hoac da rut/bi tu choi khong tinh vao so luong
  // ung vien.
  const applicants = useMemo(
    () => candidates?.filter((c) => c.status !== 'INQUIRING' && c.status !== 'WITHDRAWN' && c.status !== 'REJECTED'
      && !INVITE_LIFECYCLE_STATUSES.includes(c.status)) ?? null,
    [candidates],
  )
  // Khoi "Da moi" (them 2026-11-16) - toan bo vong doi loi moi Poster da gui: dang cho tra loi
  // (INVITED) va cac loi moi da dong (DECLINED/INVITE_EXPIRED/INVITE_REVOKED). Tach HAN khoi
  // "Ung vien" o tren: nguoi moi duoc moi chua phai ung vien (Tasker chua dong y), nen tinh vao
  // so ung vien se lam Poster tuong da co nguoi nhan viec. Loi moi DA duoc chap nhan doi sang
  // PENDING nen tu dong roi khoi khoi nay va vao dung khoi "Ung vien" - dem rieng o invitedCount.
  const invitesSent = useMemo(
    () => candidates?.filter((c) => INVITE_LIFECYCLE_STATUSES.includes(c.status)) ?? null,
    [candidates],
  )
  // Loi moi con dang cho Tasker tra loi - len dau khoi "Da moi", va la so hien o subtitle.
  const sortedInvitesSent = useMemo(
    () => (invitesSent == null ? null : [...invitesSent].sort(
      (a, b) => Number(b.status === 'INVITED') - Number(a.status === 'INVITED'),
    )),
    [invitesSent],
  )
  const pendingInviteCount = invitesSent?.filter((c) => c.status === 'INVITED').length ?? 0
  const inquiries = useMemo(() => candidates?.filter((c) => c.status === 'INQUIRING') ?? null, [candidates])
  const withdrawnOrRejected = useMemo(
    () => candidates?.filter((c) => c.status === 'WITHDRAWN' || c.status === 'REJECTED') ?? null,
    [candidates],
  )
  // Thu tu uu tien (yeu cau nguoi dung 2026-10-06, mo rong 2026-10-10): ung vien da duoc chon
  // (hasBooking) len dau, ke tiep xep theo tung muc "can chu y" (de xuat gia moi cho quyet dinh
  // uu tien hon banner chi mang tinh thong tin, xem Javadoc applicantAttentionTier), tranh Poster
  // phai cuon het danh sach moi thay co gi moi hoac bo lo 1 de xuat gia moi.
  const sortedApplicants = useMemo(
    () => (applicants == null ? null : [...applicants].sort((a, b) => {
      if (a.hasBooking !== b.hasBooking) return Number(b.hasBooking) - Number(a.hasBooking)
      return applicantAttentionTier(b) - applicantAttentionTier(a)
    })),
    [applicants],
  )
  // "X tu ung tuyen · Y nhan loi moi cua ban" o canh tieu de "Ung vien" - chi dem trong
  // applicants (da loai INQUIRING), phan nao = 0 thi an han, khong hien "0 ..." (yeu cau
  // nguoi dung, cung kieu voi dong tom tat pendingApplicantCount/inquiringApplicantCount o
  // headerContent ben duoi).
  const selfAppliedCount = applicants?.filter((c) => c.initiatedBy === 'TASKER').length ?? 0
  const invitedCount = applicants?.filter((c) => c.initiatedBy === 'POSTER').length ?? 0
  // So ung vien moi tu ung tuyen ke tu lan Poster xem gan nhat (2026-10-06, yeu cau nguoi dung) -
  // suy tu event CREATED gan nhat cua tung don con isNewSinceLastView, mat han sau khi Poster roi
  // va quay lai trang (xem markApplicantsViewed o tren).
  const newApplicantCount = applicants?.filter((c) => {
    const latest = c.events[c.events.length - 1]
    return latest?.type === 'CREATED' && latest.isNewSinceLastView
  }).length ?? 0
  const applicantBreakdown = [
    selfAppliedCount > 0 ? `${selfAppliedCount} tự ứng tuyển` : null,
    invitedCount > 0 ? `${invitedCount} nhận lời mời của bạn` : null,
    newApplicantCount > 0 ? `${newApplicantCount} mới` : null,
  ].filter(Boolean).join(' · ') || null
  // So ung vien dang co de xuat gia tu Tasker can Poster tra loi (yeu cau nguoi dung 2026-10-06) -
  // doc thang tu pendingProposalAmount/pendingProposalProposedBy da co san, khong can du lieu BE
  // moi. Dung o banner header khoi "Ung vien".
  const pendingTaskerProposalCount = applicants
    ?.filter((c) => !isCandidateEnded(c) && c.pendingProposalAmount != null && c.pendingProposalProposedBy === 'TASKER').length ?? 0
  const winner = candidates?.find((c) => c.hasBooking) ?? null
  // Khac winner (hasBooking): hasBooking tra false khi booking da CANCELLED (xem isActiveBooking()
  // ben BE), nen man "VIEC DA HUY" phai tim lai bang bookingId != null (ton tai doc lap voi
  // isActiveBooking) de con biet dung ai la Tasker tung duoc chon + cancellationReason (V152, 2026-12-17).
  const cancelledWinner = candidates?.find((c) => c.bookingId != null) ?? null
  const step = task ? (mockStep ?? lifecycleStepFor(task.status, task.awaitingCompletionConfirm)) : null

  // "Nguoi tung quan tam" (man CANCELLED/REJECTED, them 2026-10-11, yeu cau nguoi dung) - TOAN
  // BO don (ca INQUIRING), khac applicants/inquiries o tren (da tach rieng cho man OPEN). Task
  // REJECTED chua tung hien thi voi Tasker nao (con PENDING_REVIEW luc Admin tu choi) nen danh
  // sach nay luon rong cho truong hop do - khong can nhanh rieng.
  const interestedCandidates = candidates ?? []
  const interestedAppliedCount = interestedCandidates.filter((c) => c.status !== 'INQUIRING').length
  const interestedInquiryCount = interestedCandidates.filter((c) => c.status === 'INQUIRING').length
  // Khoang thoi gian co nguoi ung tuyen (som nhat - muon nhat, theo createdAt tung don) - dung lam
  // moc "X tasker ung tuyen" tren timeline the VIEC DA HUY, chi tinh don da ung tuyen that
  // (khong tinh INQUIRING, tham khao hinh mau timeline nguoi dung gui).
  const appliedTimestamps = interestedCandidates
    .filter((c) => c.status !== 'INQUIRING')
    .map((c) => c.createdAt)
    .sort()
  // "X tasker ung tuyen" chi hien 1 ngay khi nguoi dau/nguoi cuoi ung tuyen CUNG 1 ngay (yeu cau
  // nguoi dung 2026-10-11, sau khi thay formatDateTime lap lai ca 2 dau ngay giong nhau) - gio
  // dau - gio cuoi, roi moi toi ngay 1 lan. Khac ngay thi giu nguyen ca 2 moc day du (ngay rieng
  // cho tung dau) nhu truoc.
  const appliedTimeRangeLabel = (() => {
    if (appliedTimestamps.length === 0) return ''
    if (appliedTimestamps.length === 1) return formatDateTime(appliedTimestamps[0])
    const first = new Date(appliedTimestamps[0])
    const last = new Date(appliedTimestamps[appliedTimestamps.length - 1])
    const sameDay = first.getFullYear() === last.getFullYear()
      && first.getMonth() === last.getMonth() && first.getDate() === last.getDate()
    if (sameDay) {
      return `${first.toLocaleTimeString('vi-VN')} – ${last.toLocaleTimeString('vi-VN')} ${first.toLocaleDateString('vi-VN')}`
    }
    return `${formatDateTime(appliedTimestamps[0])} – ${formatDateTime(appliedTimestamps[appliedTimestamps.length - 1])}`
  })()

  useEffect(() => {
    if (!winner?.taskerId) { setWinnerProfile(null); return }
    getPublicProfile(winner.taskerId).then(setWinnerProfile).catch(() => setWinnerProfile(null))
  }, [winner?.taskerId])

  // An nut "Gui khieu nai" ngay tu dau neu booking nay da tung co khieu nai (bat ke trang
  // thai - da rut/da xu ly xong deu khong mo lai duoc, xem ComplaintFacadeImpl.fileComplaint()
  // existsByBookingId()) - truoc day de nguoi dung bam vao, dien het form moi bi bao
  // CPL_ALREADY_EXISTS (yeu cau nguoi dung 2026-11-07).
  useEffect(() => {
    if (!winner?.bookingId) { setBookingComplaint(null); return }
    findComplaintByBooking(winner.bookingId).then(setBookingComplaint).catch(() => setBookingComplaint(null))
  }, [winner?.bookingId])

  const headerContent = (
    <div className="flex flex-col gap-4">
      <Link
        to="/viec-cua-toi"
        className="flex items-center gap-1"
        style={{
          fontSize: 'var(--fs-sm)', color: 'var(--text-link)', fontWeight: 'var(--fw-bold)',
          textDecoration: 'underline', width: 'fit-content',
        }}
      >
        <Icon name="arrow-left" size={15} />Việc của tôi
      </Link>

      {task && (
        <>
          <div className="flex flex-wrap items-start justify-between" style={{ gap: 'var(--sp-4)' }}>
            <div className="tc-head-title flex flex-col items-start gap-2" style={{ minWidth: 0 }}>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
                {task.status === 'OPEN' && task.urgent && <UrgentBadge />}
              </div>
              <h1 style={{ fontSize: 'var(--fs-h2)', textWrap: 'wrap' }}>{task.title}</h1>
            </div>
            <div className="flex flex-wrap gap-2 justify-end" style={{ flexShrink: 0 }}>
              {isPosterEditable(task.status) && (
                <>
                  <Button variant="secondary" icon="pencil" onClick={() => setEditOpen(true)}>Chỉnh sửa</Button>
                  <Button variant="danger" icon="trash-2" onClick={() => setCancelOpen(true)}>Huỷ việc</Button>
                </>
              )}
              {/* Sau khi giao viec (2026-11-08, yeu cau nguoi dung): nut nhan tin Tasker nam ke "Xem chi tiet",
                  khong lap lai o tung stage trong PostAssignmentFlow nua. */}
              {winner && (task.status === 'ASSIGNED' || task.status === 'COMPLETED' || task.status === 'CLOSED') && (
                <Button variant="secondary" icon="message-square" onClick={() => navigate(`/tin-nhan/${winner.id}`)}>
                  Nhắn {winner.taskerName ?? 'Tasker'}
                </Button>
              )}
              <Button variant="secondary" icon="eye" onClick={() => setInfoOpen(true)}>Xem chi tiết</Button>
            </div>
          </div>

          {/* Viec OPEN da qua gio hen (2026-11-13): chua chon duoc Tasker theo gio cu, phai sua gio hen hoac huy truoc khi het an han. */}
          {task.scheduledAt && isTaskOverdue(task) && (
            <Alert tone="warning" title="Công việc đã quá giờ hẹn">
              {overdueNoticeText({ ...task, scheduledAt: task.scheduledAt }, graceHours)}
            </Alert>
          )}

          <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1"><Icon name={CATEGORY_ICON_BY_NAME[task.categoryName] ?? 'wrench'} size={15} />{task.categoryName}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Icon name="clock" size={15} />
              {task.scheduledAt ? formatWeekdayTime(task.scheduledAt) : 'Chưa xác định'}
            </span>
            {task.status === 'OPEN' && (task.pendingApplicantCount > 0 || task.inquiringApplicantCount > 0) && (
              <>
                <span>·</span>
                <span>
                  {[
                    task.pendingApplicantCount > 0 ? `${task.pendingApplicantCount} ứng tuyển` : null,
                    task.inquiringApplicantCount > 0 ? `${task.inquiringApplicantCount} hỏi thêm` : null,
                  ].filter(Boolean).join(' · ')}
                </span>
              </>
            )}
            {task.status !== 'OPEN' && task.taskerName != null && (
              <>
                <span>·</span>
                <span className="flex items-center gap-1"><Icon name="user" size={15} />{task.taskerName}</span>
              </>
            )}
          </div>

          {step != null && (
            <div style={{ overflowX: 'auto' }}>
              <JobLifecycleTracker current={step} style={{ minWidth: 480 }} />
            </div>
          )}
        </>
      )}
    </div>
  )

  return (
    <AppShell navValue="jobs" title={task?.title ?? 'Chi tiết công việc'} headerContent={headerContent}>
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}
      {!task && !loadError && <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>}

      {task && (
        <div className="flex flex-col gap-5">
          <div className="tc-cols-rail" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
            <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
              {task.status === 'OPEN' && (
                <>
                  <div className="flex flex-col gap-4">
                    {/* Tom tat anh huong lan doi gio gan nhat (chi hien khi da co ung vien dang
                        cho xac nhan lai - yeu cau nguoi dung 2026-10-06, tham khao hinh mau
                        "thong bao canh Ung vien"). */}
                    {task.timeChangeSummary && (
                      <Alert tone="info" title="Bạn đã đổi giờ làm">
                        Từ {task.timeChangeSummary.fromScheduledAt ? formatDateTime(task.timeChangeSummary.fromScheduledAt) : 'chưa xác định'} sang{' '}
                        {task.timeChangeSummary.toScheduledAt ? formatDateTime(task.timeChangeSummary.toScheduledAt) : 'chưa xác định'} lúc{' '}
                        {formatDateTime(task.timeChangeSummary.changedAt)}. {task.timeChangeSummary.waitingCount} ứng
                        viên đang chờ xác nhận lại
                        {task.timeChangeSummary.reconfirmedCount > 0 || task.timeChangeSummary.withdrawnCount > 0
                          ? ` (${[
                              task.timeChangeSummary.reconfirmedCount > 0
                                ? `${task.timeChangeSummary.reconfirmedCount} đã xác nhận` : null,
                              task.timeChangeSummary.withdrawnCount > 0
                                ? `${task.timeChangeSummary.withdrawnCount} đã rút` : null,
                            ].filter(Boolean).join(', ')})` : ''}
                        .
                      </Alert>
                    )}
                    {pendingTaskerProposalCount > 0 && (
                      <Alert tone="warning" title="Cần bạn trả lời giá">
                        {pendingTaskerProposalCount} ứng viên đã đề xuất giá mới, đang chờ bạn đồng ý hoặc từ chối.
                      </Alert>
                    )}
                    <CandidateSectionHeader
                      title="Ứng viên"
                      count={applicants?.length ?? 0}
                      subtitle={applicantBreakdown}
                      open={candidatesOpen}
                      onToggle={() => setCandidatesOpen((v) => !v)}
                    />
                    {candidatesOpen && (
                      <>
                        {applicants == null && !loadError && (
                          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
                        )}
                        {applicants != null && applicants.length === 0 && (
                          <EmptyState icon="user-search" title="Chưa có ai ứng tuyển việc này" />
                        )}
                        {sortedApplicants?.map((candidate) => (
                          <div key={candidate.id} className="flex flex-col gap-2">
                            <ApplicantNotificationBanner candidate={candidate} />
                            <CandidateCard
                              candidate={candidate}
                              fit={fits.get(candidate.taskerId)}
                              task={task}
                              busy={processingId === candidate.id}
                              onConfirm={() => handleSelectCandidate(candidate)}
                              onReject={() => handleReject(candidate)}
                              onViewHistory={() => setHistoryApplicationId(candidate.id)}
                              onAcceptProposal={() => handleAcceptProposal(candidate)}
                              onRejectProposal={() => handleRejectProposal(candidate)}
                              onProposePrice={() => setProposeTarget(candidate)}
                            />
                          </div>
                        ))}
                      </>
                    )}
                  </div>

                  {/* Khoi "Da moi" (them 2026-11-16, hop nhat luong "Poster moi Tasker nhan
                      viec") - noi Poster theo doi loi moi da gui: con bao lau de Tasker phan hoi,
                      thu hoi, hoac xem lai nhung loi moi da dong. An han khi chua moi ai (cung
                      quy uoc voi 2 khoi ben duoi, khac "Ung vien" luon hien du 0). */}
                  {sortedInvitesSent != null && sortedInvitesSent.length > 0 && (
                    <div className="flex flex-col gap-4">
                      <CandidateSectionHeader
                        title="Đã mời"
                        count={sortedInvitesSent.length}
                        subtitle={pendingInviteCount > 0
                          ? `${pendingInviteCount} đang chờ phản hồi, chưa tính vào số ứng viên`
                          : 'Không còn lời mời nào đang chờ phản hồi'}
                        open={invitesOpen}
                        onToggle={() => setInvitesOpen((v) => !v)}
                      />
                      {/* Loi moi con dang cho (INVITED) ve bang CHINH CandidateCard cua khoi "Ung
                          vien" (yeu cau nguoi dung 2026-11-16): Poster thuong luong gia va thay nut
                          "Chon nguoi nay" ngay tai day giong phia Tasker, thay vi chi lam duoc trong
                          khung chat. Nut do con disabled den khi Tasker nhan loi moi (BE confirm()
                          doi status=PENDING) - CandidateCard tu lo phan nay. Loi moi da dong van
                          dung dong gon ClosedInviteRow. */}
                      {invitesOpen && sortedInvitesSent.map((invite) => (
                        invite.status === 'INVITED' ? (
                          <CandidateCard
                            key={invite.id}
                            candidate={invite}
                            task={task}
                            busy={processingId === invite.id}
                            onConfirm={() => setConfirmTarget(invite)}
                            onReject={() => handleReject(invite)}
                            onViewHistory={() => setHistoryApplicationId(invite.id)}
                            onAcceptProposal={() => handleAcceptProposal(invite)}
                            onRejectProposal={() => handleRejectProposal(invite)}
                            onProposePrice={() => setProposeTarget(invite)}
                            onRevokeInvite={() => handleRevokeInvite(invite)}
                          />
                        ) : (
                          <ClosedInviteRow key={invite.id} invite={invite} />
                        )
                      ))}
                    </div>
                  )}

                  {/* Khoi rieng cho nguoi "chi dang hoi them" (status INQUIRING) - an han
                      toan bo khoi neu khong co ai (yeu cau nguoi dung: "= 0 thì không cần
                      hiện"), khac voi "Ung vien" o tren luon hien du 0. */}
                  {inquiries != null && inquiries.length > 0 && (
                    <div className="flex flex-col gap-4">
                      <CandidateSectionHeader
                        title="Đang hỏi thêm"
                        count={inquiries.length}
                        subtitle="Chưa ứng tuyển, không tính vào số ứng viên"
                        open={inquiringOpen}
                        onToggle={() => setInquiringOpen((v) => !v)}
                      />
                      {inquiringOpen && inquiries.map((candidate) => (
                        <div key={candidate.id} className="flex flex-col gap-2">
                          <ApplicantNotificationBanner candidate={candidate} />
                          <CandidateCard
                            candidate={candidate}
                            fit={fits.get(candidate.taskerId)}
                            task={task}
                            busy={processingId === candidate.id}
                            onConfirm={() => handleSelectCandidate(candidate)}
                            onReject={() => handleReject(candidate)}
                            onViewHistory={() => setHistoryApplicationId(candidate.id)}
                            onAcceptProposal={() => handleAcceptProposal(candidate)}
                            onRejectProposal={() => handleRejectProposal(candidate)}
                            onProposePrice={() => setProposeTarget(candidate)}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Khoi rieng cho ung vien da rut ung tuyen hoac bi tu choi (status
                      WITHDRAWN/REJECTED, them 2026-10-16, yeu cau nguoi dung) - an han toan bo
                      khoi neu khong co ai, cung quy uoc voi khoi "Dang hoi them" o tren. */}
                  {withdrawnOrRejected != null && withdrawnOrRejected.length > 0 && (
                    <div className="flex flex-col gap-4">
                      <CandidateSectionHeader
                        title="Đã rút & từ chối"
                        count={withdrawnOrRejected.length}
                        subtitle="Không còn hoạt động, không tính vào số ứng viên"
                        open={withdrawnOpen}
                        onToggle={() => setWithdrawnOpen((v) => !v)}
                      />
                      {withdrawnOpen && withdrawnOrRejected.map((candidate) => (
                        <div key={candidate.id} className="flex flex-col gap-2">
                          <ApplicantNotificationBanner candidate={candidate} />
                          <CandidateCard
                            candidate={candidate}
                            fit={fits.get(candidate.taskerId)}
                            task={task}
                            busy={processingId === candidate.id}
                            onConfirm={() => handleSelectCandidate(candidate)}
                            onReject={() => handleReject(candidate)}
                            onViewHistory={() => setHistoryApplicationId(candidate.id)}
                            onAcceptProposal={() => handleAcceptProposal(candidate)}
                            onRejectProposal={() => handleRejectProposal(candidate)}
                            onProposePrice={() => setProposeTarget(candidate)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {(task.status === 'ASSIGNED' || task.status === 'COMPLETED' || task.status === 'CLOSED') && (
                winner ? (
                  <>
                    <PostAssignmentFlow
                      role="POSTER"
                      taskId={task.id}
                      otherName={winner.taskerName ?? 'Tasker'}
                      scheduledAt={task.scheduledAt}
                      addressText={task.addressText}
                      lat={task.lat}
                      lng={task.lng}
                      chatHref={`/tin-nhan/${winner.id}`}
                      winningApplicationId={task.winningApplicationId}
                      feeBaseAmount={winner.agreedPriceAmount ?? task.budgetAmount}
                      bookingStatus={winner.bookingStatus ?? 'CONFIRMED'}
                      onRefresh={refresh}
                      onStageChange={setMockStep}
                    />
                    <Card padding="var(--sp-5)">
                      <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-4)' }}>Tasker nhận việc</h2>
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-3">
                          <CounterpartAvatarButton accountId={winner.taskerId} viewerRole="POSTER" name={winner.taskerName ?? 'Tasker'} src={winnerProfile?.avatarUrl ?? winner.taskerAvatarUrl ?? undefined} size={56} />
                          <span style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{winner.taskerName ?? 'Tasker'}</span>
                        </div>
                        {winnerProfile?.phone && (
                          <div style={{ textAlign: 'right' }}>
                            <div className="tc-label">Số điện thoại</div>
                            <div className="tc-num" style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{winnerProfile.phone}</div>
                          </div>
                        )}
                      </div>
                      <p style={{ margin: 'var(--sp-3) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                        Hãy trao đổi qua tin nhắn trong TaskConnect để mọi thoả thuận về giá được lưu lại làm bằng chứng khi có tranh chấp.
                      </p>
                    </Card>
                    {/* The "Gui khieu nai" (screen 01) - chi hien khi booking cua winner da
                        COMPLETED va con trong cua so 72h (bookingCompletedAt + 72h), xem
                        hoursLeft() ben KhieuNaiMoiPage.tsx - dung lai logic tai day de an the khi
                        qua han, khong de Poster bam vao roi moi bao loi. */}
                    {winner.bookingId != null && winner.bookingStatus === 'COMPLETED' && winner.bookingCompletedAt != null
                      && bookingComplaint == null
                      && (new Date(winner.bookingCompletedAt).getTime() + 72 * 60 * 60 * 1000) > Date.now() && (
                      <Card tone="sunken" padding="var(--sp-5)">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div>
                            <div className="flex items-center gap-2 tc-label">
                              <Icon name="shield-alert" size={15} />
                              Có vấn đề với công việc này?
                            </div>
                            <p style={{ margin: 'var(--sp-2) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55, maxWidth: 480 }}>
                              Bạn có thể gửi khiếu nại trong vòng 72 giờ kể từ khi xác nhận hoàn tất nếu chất lượng không đạt, làm thiếu việc, hoặc tài sản bị hư hỏng.
                            </p>
                          </div>
                          <Button variant="secondary" icon="flag" onClick={() => navigate(`/viec-cua-toi/${task.id}/khieu-nai/moi`)}>
                            Gửi khiếu nại
                          </Button>
                        </div>
                      </Card>
                    )}
                  </>
                ) : (
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    Không tìm thấy thông tin Tasker đã nhận việc này.
                  </p>
                )
              )}

              {/* The "VIEC DA HUY"/"BAI DANG BI TU CHOI" (them 2026-10-11, yeu cau nguoi dung,
                  tham khao hinh mau "chi tiet cong viec khi huy/bi tu choi") - thay cho Alert ly
                  do don le truoc day, gom ca ly do + 1 dong thoi gian ngan (dung createdAt/
                  updatedAt that co san, KHONG bia them lich su trang thai chi tiet hon - UC08
                  "theo doi vong doi" day du van de dot sau, xem comment dau file). */}
              {task.status === 'EXPIRED' && (
                <Card tone="sunken" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
                  <div className="flex items-center gap-2 tc-label">
                    <Icon name="clock" size={15} />
                    Việc đã hết hạn
                  </div>
                  <strong style={{ fontSize: 'var(--fs-h3)' }}>
                    Việc tự đóng{task.scheduledAt ? ` vì đã quá giờ hẹn (${formatWeekdayTime(task.scheduledAt)})` : ''} mà chưa chọn người làm
                  </strong>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                    {interestedAppliedCount > 0
                      ? `${interestedAppliedCount} ứng viên đã được báo việc không còn nhận người, các cuộc trò chuyện chỉ còn để xem lại.`
                      : 'Chưa có ai ứng tuyển.'} Bạn có thể đăng lại việc này với giờ hẹn mới.
                  </p>
                  <Button variant="secondary" icon="file-plus-2" onClick={() => navigate('/dang-viec')} style={{ alignSelf: 'flex-start' }}>
                    Đăng việc mới
                  </Button>
                </Card>
              )}

              {task.status === 'CANCELLED' && cancelledWinner && (
                // Huy SAU KHI da chon tasker (POSTER_CANCELLED/TASKER_NO_SHOW/TASKER_CANCELLED_MID_JOB,
                // V152, 2026-12-17) - khac han nhanh ben duoi (huy truoc khi chon ai), nen dung copy + mot
                // dong thoi gian rieng, KHONG dùng appliedTimestamps/interestedAppliedCount (khong con y nghia).
                <Card tone="sunken" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
                  <div className="flex items-center gap-2 tc-label">
                    <Icon name="trash-2" size={15} />
                    Lịch hẹn đã huỷ
                  </div>
                  <div>
                    <strong style={{ fontSize: 'var(--fs-h3)' }}>
                      {cancelledWinner.cancellationReason
                        ? CANCELLED_BOOKING_COPY[cancelledWinner.cancellationReason].label
                        : 'Lịch hẹn đã huỷ'} lúc {formatDateTime(task.updatedAt)}
                    </strong>
                    <p style={{ margin: 'var(--sp-2) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                      {cancelledWinner.cancellationReason
                        ? CANCELLED_BOOKING_COPY[cancelledWinner.cancellationReason].detail
                        : `Lịch hẹn với ${cancelledWinner.taskerName ?? 'Tasker'} đã bị huỷ.`}
                    </p>
                  </div>
                </Card>
              )}

              {task.status === 'CANCELLED' && !cancelledWinner && (
                <Card tone="sunken" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
                  <div className="flex items-center gap-2 tc-label">
                    <Icon name="trash-2" size={15} />
                    Việc đã huỷ
                  </div>
                  <div>
                    <strong style={{ fontSize: 'var(--fs-h3)' }}>Bạn đã huỷ việc lúc {formatDateTime(task.updatedAt)}</strong>
                    <p style={{ margin: 'var(--sp-2) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                      {interestedAppliedCount > 0
                        ? `Bạn huỷ khi chưa chọn tasker nên chưa có tiền nào được lưu trên hệ thống. ${interestedAppliedCount} ứng viên đã được báo việc không còn nhận người.`
                        : 'Bạn huỷ khi chưa chọn tasker nên chưa có tiền nào được lưu trên hệ thống và chưa có ai ứng tuyển.'}
                    </p>
                  </div>
                  {task.cancelReason && <Alert tone="info" title="Lý do huỷ">{task.cancelReason}</Alert>}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)', paddingTop: 'var(--sp-4)' }}>
                    <div className="flex items-center gap-2">
                      <Icon name="file-plus-2" size={16} style={{ color: 'var(--text-muted)' }} />
                      <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>Bạn đăng việc</span>
                      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatDateTime(task.createdAt)}</span>
                    </div>
                    {appliedTimestamps.length > 0 && (
                      <div className="flex items-center gap-2">
                        <Icon name="users" size={16} style={{ color: 'var(--text-muted)' }} />
                        <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>{interestedAppliedCount} tasker ứng tuyển</span>
                        <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                          {appliedTimeRangeLabel}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Icon name="trash-2" size={16} style={{ color: 'var(--text-muted)' }} />
                      <span style={{ flex: 1, fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>Bạn huỷ việc</span>
                      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatDateTime(task.updatedAt)}</span>
                    </div>
                  </div>
                </Card>
              )}

              {task.status === 'REJECTED' && (
                <Card tone="sunken" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
                  <div className="flex items-center gap-2 tc-label">
                    <Icon name="shield-x" size={15} />
                    Bài đăng bị từ chối
                  </div>
                  <div>
                    <strong style={{ fontSize: 'var(--fs-h3)' }}>Admin chưa duyệt bài đăng của bạn</strong>
                    <p style={{ margin: 'var(--sp-2) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                      Bài chưa hiển thị với tasker nào nên chưa có ứng viên và chưa có tiền nào bị giữ.
                    </p>
                  </div>
                  {task.rejectionReason && <Alert tone="danger" title="Lý do từ chối">{task.rejectionReason}</Alert>}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)', paddingTop: 'var(--sp-4)' }}>
                    <div className="flex items-center gap-2">
                      <Icon name="file-plus-2" size={16} style={{ color: 'var(--text-muted)' }} />
                      <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>Bạn gửi bài đăng</span>
                      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatDateTime(task.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Icon name="shield-x" size={16} style={{ color: 'var(--text-muted)' }} />
                      <span style={{ flex: 1, fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>Admin từ chối</span>
                      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatDateTime(task.updatedAt)}</span>
                    </div>
                  </div>
                </Card>
              )}
            </div>

            <div className="flex flex-col gap-4" style={{ position: 'sticky', top: 'var(--sp-5)' }}>
              {task.status === 'OPEN' && (
                <Card padding="var(--sp-5)">
                  <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                    <Icon name="wallet" size={15} />
                    {task.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'}
                  </div>
                  <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                    {formatBudget(task.budgetAmount)}
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Ngân sách bạn đưa ra. Bạn chưa bị trừ tiền — tiền chỉ được lưu trên hệ thống khi bạn chọn tasker và chốt giá.
                  </p>
                  <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                  <DataRow label="Đề nghị thấp nhất" value={lowestOffer != null ? formatBudget(lowestOffer) : 'Chưa có'} numeric />
                  <DataRow label="Đề nghị cao nhất" value={highestOffer != null ? formatBudget(highestOffer) : 'Chưa có'} numeric strong />
                </Card>
              )}
              {task.status === 'OPEN' && (
                <Alert tone="info" title="Chốt số tách khỏi giao việc">
                  Số trong chat chỉ là lời nói. Giá chốt chỉ đổi khi một đề xuất được bấm Đồng ý trong hội thoại.
                </Alert>
              )}
              {task.status === 'OPEN' && (
                <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Phí nền tảng 8% do người nhận việc chịu, tính trên giá đã chốt. Bạn trả đúng số tiền đã chốt cộng các khoản phát sinh bạn đồng ý.
                </p>
              )}

              {(task.status === 'ASSIGNED' || task.status === 'COMPLETED' || task.status === 'CLOSED') && extraCostSummary && (
                <>
                  {/* Don tra tien mat (FEE_ONLY_ESCROW) khong giu gi qua he thong - hien the rieng, tranh "da tam giu"/"con phai tra them" sai. */}
                  {extraCostSummary.paymentMethod === 'FEE_ONLY_ESCROW' ? (
                    <Card tone="money" padding="var(--sp-5)">
                      <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                        <Icon name="hand-coins" size={15} />
                        {task.status === 'ASSIGNED' ? 'Bạn sẽ trả' : 'Bạn đã trả'}
                      </div>
                      <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                        {formatVnd(extraCostSummary.requiredTotal)}
                      </div>
                      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                        Bạn trả trực tiếp cho tasker khi xong việc, hệ thống không giữ khoản này.
                      </p>
                      <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                      <DataRow label="Giá đã chốt" value={formatVnd(extraCostSummary.feeBaseAmount)} numeric strong />
                    </Card>
                  ) : (
                    <Card tone="money" padding="var(--sp-5)">
                      <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                        <Icon name="lock" size={15} />
                        Tổng bạn phải trả
                      </div>
                      <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                        {formatVnd(extraCostSummary.requiredTotal)}
                      </div>
                      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                        Tiền được giữ trên hệ thống đến khi bạn xác nhận hoàn tất. Không khoản nào bị trừ trước đó.
                      </p>
                      <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                      <DataRow label="Giá đã chốt · đã lưu trên hệ thống" value={formatVnd(extraCostSummary.feeBaseAmount)} numeric />
                      <DataRow label="Phát sinh đã đồng ý" value={`+${formatVnd(extraCostSummary.confirmedExtraTotal)}`} numeric />
                      <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', margin: 'var(--sp-3) 0' }} />
                      <DataRow label="Còn phải trả thêm" value={formatVnd(extraCostSummary.deltaNeeded)} numeric strong />
                    </Card>
                  )}
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Bạn không trả phí nền tảng. Mọi thay đổi giá đều qua đề xuất trong tin nhắn và cần bạn bấm Đồng ý.
                  </p>
                </>
              )}

              {/* Rieng CANCELLED SAU KHI da chon tasker (cancelledWinner, V152, 2026-12-17) - khac
                  the "Khong co khoan nao" ben duoi (chi dung cho huy TRUOC khi chon ai): tien da tung
                  duoc giu (tru khi tra tien mat FEE_ONLY_ESCROW) va da hoan lai 100% ngay khi huy (ca
                  POSTER_CANCELLED/TASKER_NO_SHOW/TASKER_CANCELLED_MID_JOB deu goi paymentFacade.refund()
                  - xem BookingFacadeImpl.doCancelForNoShow()/cancelMidJobByTasker()/cancelByPoster()). */}
              {task.status === 'CANCELLED' && cancelledWinner && (
                <Card tone="money" padding="var(--sp-5)">
                  <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                    <Icon name="wallet" size={15} />
                    {cancelledWinner.paymentMethod === 'FEE_ONLY_ESCROW' ? 'Không có khoản nào' : 'Đã hoàn lại 100%'}
                  </div>
                  <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                    {cancelledWinner.paymentMethod === 'FEE_ONLY_ESCROW' ? '0 đ' : formatVnd(cancelledWinner.agreedPriceAmount ?? 0)}
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {cancelledWinner.paymentMethod === 'FEE_ONLY_ESCROW'
                      ? 'Việc này trả tiền mặt trực tiếp, hệ thống không giữ khoản nào nên không cần hoàn tiền.'
                      : 'Toàn bộ số tiền đã tạm giữ trên hệ thống đã được hoàn lại về tài khoản bạn đã dùng để chuyển khoản.'}
                  </p>
                  {cancelledWinner.paymentMethod !== 'FEE_ONLY_ESCROW' && (
                    <>
                      <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                      <DataRow label="Giá đã chốt · đã tạm giữ" value={formatVnd(cancelledWinner.agreedPriceAmount ?? 0)} numeric />
                      <DataRow label="Hoàn lại" value={formatVnd(cancelledWinner.agreedPriceAmount ?? 0)} numeric strong />
                    </>
                  )}
                </Card>
              )}

              {/* The vi cho man CANCELLED (huy TRUOC khi chon tasker)/REJECTED/EXPIRED (them
                  2026-10-11) - cac truong hop nay escrow CHAC CHAN chua tung giu dong nao - so lieu 0
                  o day la that, khong phai placeholder cho tinh toan chua lam. */}
              {((task.status === 'CANCELLED' && !cancelledWinner) || task.status === 'REJECTED' || task.status === 'EXPIRED') && (
                <Card tone="money" padding="var(--sp-5)">
                  <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                    <Icon name="wallet" size={15} />
                    Không có khoản nào
                  </div>
                  <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                    0 đ
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {task.status === 'CANCELLED'
                      ? 'Bạn huỷ khi chưa chọn tasker nên chưa bị trừ tiền.'
                      : task.status === 'EXPIRED'
                        ? 'Việc hết hạn khi chưa chọn tasker nên chưa bị trừ tiền.'
                        : 'Bài chưa được duyệt nên chưa bị trừ tiền.'}
                  </p>
                  <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                  <DataRow label="Đã lưu trên hệ thống" value="0 đ" numeric />
                  {task.status === 'CANCELLED' && <DataRow label="Phí huỷ" value="0 đ" numeric />}
                  <DataRow label="Hoàn lại" value="0 đ" numeric strong />
                </Card>
              )}
            </div>
          </div>

          {/* "Nguoi tung quan tam" - danh sach CHI XEM (them 2026-10-11, yeu cau nguoi dung) cho
              man CANCELLED/REJECTED, dat BEN DUOI ca 2 the tren. REJECTED luon rong (task chua
              tung len OPEN nen chua tung hien voi Tasker nao) nen tu an ca khoi, khong can rieng
              dieu kien theo status. Dung lai nguyen du lieu candidates da fetch o tren (ten, anh
              dai dien, trang thai, gia de xuat neu co, thoi gian ung tuyen/hoi them) - KHONG goi
              them getPublicProfile cho tung nguoi de lay diem/khoang cach (yeu cau nguoi dung:
              dung du lieu san co, tranh N loi goi API moi lan mo trang). */}
          {(task.status === 'CANCELLED' || task.status === 'REJECTED' || task.status === 'EXPIRED') && interestedCandidates.length > 0 && (
            <div className="flex flex-col gap-4">
              <CandidateSectionHeader
                title="Người từng quan tâm"
                count={interestedCandidates.length}
                subtitle={[
                  interestedAppliedCount > 0 ? `${interestedAppliedCount} ứng viên` : null,
                  interestedInquiryCount > 0 ? `${interestedInquiryCount} hỏi thăm` : null,
                  'chỉ xem',
                ].filter(Boolean).join(' · ')}
                open={interestedOpen}
                onToggle={() => setInterestedOpen((v) => !v)}
              />
              {interestedOpen && (
                <Card padding="var(--sp-2) var(--sp-5)">
                  {[...interestedCandidates]
                    .sort((a, b) => {
                      if ((a.status === 'INQUIRING') !== (b.status === 'INQUIRING')) {
                        return Number(a.status === 'INQUIRING') - Number(b.status === 'INQUIRING')
                      }
                      return a.createdAt.localeCompare(b.createdAt)
                    })
                    .map((candidate) => {
                      const price = candidate.agreedPriceAmount ?? candidate.pendingProposalAmount
                      return (
                        <div
                          key={candidate.id}
                          className="flex items-center gap-3"
                          style={{ padding: 'var(--sp-3) 0', borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}
                        >
                          <CounterpartAvatarButton accountId={candidate.taskerId} viewerRole="POSTER" name={candidate.taskerName ?? 'Tasker'} src={candidate.taskerAvatarUrl ?? undefined} size={40} />
                          <div className="flex-1" style={{ minWidth: 0 }}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong style={{ fontSize: 'var(--fs-body)' }}>{candidate.taskerName ?? 'Tasker'}</strong>
                              <Badge tone={CANDIDATE_STATUS_TONE[candidate.status]}>{CANDIDATE_STATUS_LABEL[candidate.status]}</Badge>
                            </div>
                            <div style={{ marginTop: 2, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                              {candidate.status === 'INQUIRING' ? 'Hỏi thêm lúc' : 'Ứng tuyển lúc'} {formatDateTime(candidate.createdAt)}
                            </div>
                          </div>
                          {price != null && (
                            <span className="tc-num" style={{ flex: '0 0 auto', fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)', color: 'var(--text-title)' }}>
                              {formatVnd(price)}
                            </span>
                          )}
                          <Button variant="ghost" size="sm" icon="message-square" onClick={() => navigate(`/tin-nhan/${candidate.id}`)} style={{ flex: '0 0 auto' }}>
                            Xem tin nhắn
                          </Button>
                        </div>
                      )
                    })}
                  <p style={{ margin: 0, padding: 'var(--sp-3) 0', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Danh sách chỉ để bạn xem lại, không còn chọn hay đề nghị giá được nữa. Muốn làm lại, hãy đăng lại việc và mời họ.
                  </p>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {confirmTarget && task && (
        <ConfirmDialog
          taskerName={confirmTarget.taskerName}
          feeBase={(confirmTarget.agreedPriceAmount ?? task.budgetAmount)!}
          onClose={() => setConfirmTarget(null)}
          onConfirmed={handleConfirmed}
        />
      )}

      {historyApplicationId && (
        <DialogViewport>
          <Dialog title="Lịch sử giá" onClose={() => setHistoryApplicationId(null)}>
            <PriceHistoryPanel applicationId={historyApplicationId} />
          </Dialog>
        </DialogViewport>
      )}

      {proposeTarget && (
        <ProposePriceDialog
          taskerName={proposeTarget.taskerName}
          busy={proposing}
          onClose={() => setProposeTarget(null)}
          onSubmit={handleSubmitProposal}
        />
      )}

      {infoOpen && task && (
        <DialogViewport>
          <Dialog title={task.title} subtitle={task.categoryName} onClose={() => setInfoOpen(false)} style={{ maxWidth: 640 }}>
            <div style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}>
              <div className="flex flex-col gap-4">
                {task.imageUrls.length > 0 && (
                  <Button
                    variant="secondary" size="sm" icon="image"
                    onClick={() => lightbox.open(task.imageUrls, 0)}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    Xem ảnh ({task.imageUrls.length})
                  </Button>
                )}
                <p style={{ fontSize: 'var(--fs-body)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{task.description}</p>
                <DataRow label="Địa chỉ" value={task.addressText} />
                {task.locationType && <DataRow label="Loại địa điểm" value={LOCATION_TYPE_LABELS[task.locationType]} />}
                {task.arrivalNotes && <DataRow label="Lưu ý khi tới nơi" value={task.arrivalNotes} />}
                <DataRow label="Tình trạng vật tư" value={SUPPLIES_STATUS_LABELS[task.suppliesStatus]} />
                {task.suppliesNote && <DataRow label="Mô tả thêm về vật tư" value={task.suppliesNote} />}
                <DataRow label={task.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'} value={formatBudget(task.budgetAmount)} numeric />
                <DataRow label="Thời gian mong muốn" value={task.scheduledAt ? formatDateTime(task.scheduledAt) : 'Chưa xác định'} />
                <DataRow label="Đăng lúc" value={formatDateTime(task.createdAt)} />
              </div>
            </div>
          </Dialog>

          {lightbox.viewerUrl && (
            <ImageLightbox
              url={lightbox.viewerUrl}
              zoom={lightbox.viewerZoom}
              rotation={lightbox.viewerRotation}
              onClose={lightbox.close}
              onZoomIn={lightbox.zoomIn}
              onZoomOut={lightbox.zoomOut}
              onRotate={lightbox.rotate}
              index={lightbox.index}
              total={lightbox.total}
              onNext={lightbox.next}
              onPrev={lightbox.prev}
              onGoTo={lightbox.goTo}
            />
          )}
        </DialogViewport>
      )}

      {editOpen && task && (
        <EditTaskDialog task={task} onClose={() => setEditOpen(false)} onSaved={refresh} />
      )}
      {cancelOpen && task && (
        <CancelTaskDialog task={task} onClose={() => setCancelOpen(false)} onCancelled={() => navigate('/viec-cua-toi')} />
      )}
    </AppShell>
  )
}

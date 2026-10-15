import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { LifecycleTracker } from '@ds/components/marketplace/LifecycleTracker'
import { Textarea } from '@ds/components/forms/Textarea'
import { AppShell } from '../components/AppShell.tsx'
import { DialogViewport } from '../components/DialogViewport.tsx'
import { ImageLightbox } from '../components/ImageLightbox.tsx'
import {
  confirmApplication, getExtraCostSummary, getTask, getTaskApplicants, markApplicantsViewed, markTaskViewed,
  rejectApplication,
} from '../api/tasks.ts'
import type { ExtraCostMoneySummaryResponse, PaymentMethod, TaskApplicationResponse, TaskResponse } from '../api/tasks.ts'
import { acceptPriceProposal, createPriceProposal, getMessages, rejectPriceProposal } from '../api/chat.ts'
import { getPublicProfile } from '../api/users.ts'
import type { PublicProfileResponse } from '../api/users.ts'
import { ApiError } from '../api/client.ts'
import { useToastStore } from '../stores/useToastStore.ts'
import { LOCATION_TYPE_LABELS } from '../utils/locationType.ts'
import { SUPPLIES_STATUS_LABELS } from '../utils/suppliesStatus.ts'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, formatThousandVnd } from '../utils/taskForm.ts'
import { useImageLightbox } from '../utils/useImageLightbox.ts'
import { useLockBodyScroll } from '../utils/useLockBodyScroll.ts'
import { formatVnd } from '../features/chat/chatFormat.ts'
import { PriceHistoryPanel } from '../features/chat/components/PriceHistoryPanel.tsx'
import { CancelTaskDialog } from '../features/tasks/components/CancelTaskDialog.tsx'
import { EditTaskDialog } from '../features/tasks/components/EditTaskDialog.tsx'
import { PostAssignmentFlow } from '../features/tasks/components/PostAssignmentFlow.tsx'
import {
  CATEGORY_ICON_BY_NAME, formatBudget, formatDateTime, formatWeekdayTime, isPosterEditable, lifecycleStepFor,
  TASK_STATUS_LABEL, TASK_STATUS_TONE,
} from './MyTasksPage.tsx'
import { ApplicantNotificationBanner, applicantAttentionTier, CandidateCard, ConfirmDialog } from './TaskCandidatesPage.tsx'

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
export function TaskDetailPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const navigate = useNavigate()
  const lightbox = useImageLightbox()
  const [task, setTask] = useState<TaskResponse | null>(null)
  const [candidates, setCandidates] = useState<TaskApplicationResponse[] | null>(null)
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
  // Dong/mo doc lap 2 khoi "Ung vien" va "Dang hoi them" (yeu cau nguoi dung 2026-10-06) -
  // mac dinh mo ca hai, giu dung hanh vi hien thi nhu truoc khi tach khoi.
  const [candidatesOpen, setCandidatesOpen] = useState(true)
  const [inquiringOpen, setInquiringOpen] = useState(true)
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
  useLockBodyScroll(infoOpen)

  const refresh = () => {
    if (!taskId) return
    Promise.all([getTask(taskId), getTaskApplicants(taskId)])
      .then(([taskResponse, applicants]) => { setTask(taskResponse); setCandidates(applicants) })
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được công việc.'))
  }
  useEffect(refresh, [taskId])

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
  // nao (ca agreedPriceAmount lan pendingProposalAmount deu null).
  const offerAmounts = useMemo(
    () => (candidates ?? [])
      .map((c) => c.agreedPriceAmount ?? c.pendingProposalAmount)
      .filter((amount): amount is number => amount != null),
    [candidates],
  )
  const lowestOffer = offerAmounts.length > 0 ? Math.min(...offerAmounts) : null
  const highestOffer = offerAmounts.length > 0 ? Math.max(...offerAmounts) : null
  // Tach rieng "Dang hoi them" (status INQUIRING - chua ung tuyen that, chi dang chat hoi
  // truoc) khoi "Ung vien" that su (moi status con lai) - yeu cau nguoi dung 2026-10-06: 2
  // khoi hien thi rieng, nguoi chi hoi them khong tinh vao so luong ung vien.
  const applicants = useMemo(() => candidates?.filter((c) => c.status !== 'INQUIRING') ?? null, [candidates])
  const inquiries = useMemo(() => candidates?.filter((c) => c.status === 'INQUIRING') ?? null, [candidates])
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
    ?.filter((c) => c.pendingProposalAmount != null && c.pendingProposalProposedBy === 'TASKER').length ?? 0
  const winner = candidates?.find((c) => c.hasBooking) ?? null
  const step = task ? (mockStep ?? lifecycleStepFor(task.status)) : null

  useEffect(() => {
    if (!winner?.taskerId) { setWinnerProfile(null); return }
    getPublicProfile(winner.taskerId).then(setWinnerProfile).catch(() => setWinnerProfile(null))
  }, [winner?.taskerId])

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
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-4)', alignItems: 'start' }}>
            <div className="flex flex-col items-start gap-2" style={{ minWidth: 0 }}>
              <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
              <h1 style={{ fontSize: 'var(--fs-h2)' }}>{task.title}</h1>
            </div>
            <div className="flex gap-2 justify-end" style={{ flexShrink: 0 }}>
              {isPosterEditable(task.status) && (
                <>
                  <Button variant="secondary" size="sm" icon="pencil" onClick={() => setEditOpen(true)}>Chỉnh sửa</Button>
                  <Button variant="danger" size="sm" icon="trash-2" onClick={() => setCancelOpen(true)}>Huỷ việc</Button>
                </>
              )}
              <Button variant="secondary" size="sm" icon="eye" onClick={() => setInfoOpen(true)}>Xem chi tiết</Button>
            </div>
          </div>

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
              <LifecycleTracker current={step} style={{ minWidth: 480 }} />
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
          {task.status === 'REJECTED' && task.rejectionReason && (
            <Alert tone="danger" title="Lý do công việc bị từ chối">{task.rejectionReason}</Alert>
          )}
          {task.status === 'CANCELLED' && (
            <Alert tone="info" title="Công việc đã huỷ">
              Công việc này đã bị huỷ, không còn hoạt động nào tiếp theo.
              {task.cancelReason && ` Lý do: ${task.cancelReason}`}
            </Alert>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 340px', gap: 'var(--sp-6)', alignItems: 'start' }}>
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
                              task={task}
                              busy={processingId === candidate.id}
                              onConfirm={() => setConfirmTarget(candidate)}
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
                            task={task}
                            busy={processingId === candidate.id}
                            onConfirm={() => setConfirmTarget(candidate)}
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
                          <Avatar name={winner.taskerName ?? 'Tasker'} src={winnerProfile?.avatarUrl ?? winner.taskerAvatarUrl ?? undefined} size={56} />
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
                  </>
                ) : (
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    Không tìm thấy thông tin Tasker đã nhận việc này.
                  </p>
                )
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
                    Ngân sách bạn đưa ra. Ví chưa bị trừ gì — tiền chỉ được tạm giữ khi bạn chọn tasker và chốt giá.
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
                  Phí nền tảng 8% do người nhận việc chịu, trừ khi giải ngân. Bạn trả đúng số tiền đã chốt cộng các khoản phát sinh bạn đồng ý.
                </p>
              )}

              {(task.status === 'ASSIGNED' || task.status === 'COMPLETED' || task.status === 'CLOSED') && extraCostSummary && (
                <>
                  <Card tone="money" padding="var(--sp-5)">
                    <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                      <Icon name="lock" size={15} />
                      Tổng bạn phải trả
                    </div>
                    <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                      {formatVnd(extraCostSummary.requiredTotal)}
                    </div>
                    <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      Tiền được giữ đến khi bạn nghiệm thu. Không khoản nào bị trừ trước khi bạn xác nhận hoàn tất.
                    </p>
                    <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                    <DataRow label="Giá đã chốt · đã tạm giữ" value={formatVnd(extraCostSummary.feeBaseAmount)} numeric />
                    <DataRow label="Phát sinh đã đồng ý" value={`+${formatVnd(extraCostSummary.approvedExtraTotal)}`} numeric />
                    <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', margin: 'var(--sp-3) 0' }} />
                    <DataRow label="Còn phải trả thêm" value={formatVnd(extraCostSummary.deltaNeeded)} numeric strong />
                  </Card>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Bạn không trả phí nền tảng. Mọi thay đổi giá đều qua đề xuất trong tin nhắn và cần bạn bấm Đồng ý.
                  </p>
                </>
              )}
            </div>
          </div>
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

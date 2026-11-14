import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { ReviewRow } from '@ds/components/marketplace/ReviewRow'
import { StatusPill } from '@ds/components/marketplace/StatusPill'
import { Textarea } from '@ds/components/forms/Textarea'
import { DirectionsModal } from '../../../components/DirectionsModal.tsx'
import { CancelBookingDialog } from './CancelBookingDialog.tsx'
import {
  approveExtraCostBatch,
  confirmApplicationCompletion,
  confirmExtraCostPrice,
  getBookingPayoutStatus,
  getExtraCostSummary,
  getPlatformFeeObligation,
  markBookingArrived,
  rejectExtraCostBatch,
  reportApplicationDone,
  requestPlatformFeeObligationCheckoutLink,
  startBookingMoving,
  startBookingWorking,
  submitExtraCostBatch,
  topUpExtraCostEscrow,
  withdrawExtraCostBatch,
} from '../../../api/tasks.ts'
import type {
  BookingPayoutStatusResponse,
  BookingStatus,
  ConfirmExtraCostItemPrice,
  ExtraCostItemInput,
  ExtraCostMoneySummaryResponse,
  ExtraCostWithdrawReason,
  PlatformFeeObligationSummary,
} from '../../../api/tasks.ts'
import {
  acceptRescheduleProposal,
  createRescheduleProposal,
  getPendingRescheduleProposal,
  rejectRescheduleProposal,
  withdrawRescheduleProposal,
} from '../../../api/chat.ts'
import type { ChatMessageResponse } from '../../../api/chat.ts'
import { getSystemParameters } from '../../../api/systemParameters.ts'
import { ApiError } from '../../../api/client.ts'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { formatVnd } from '../../chat/chatFormat.ts'
import { useGeolocationReporter } from '../../booking/useGeolocationReporter.ts'
import { useBookingStatusSocket } from '../../booking/useBookingStatusSocket.ts'
import { useExtraCostSocket } from '../../booking/useExtraCostSocket.ts'
import { useRescheduleProposalSocket } from '../../booking/useRescheduleProposalSocket.ts'
import { useReviewsSocket } from '../../booking/useReviewsSocket.ts'
import { getReviews, submitReview } from '../../../api/reviews.ts'
import type { ReviewPairResponse } from '../../../api/reviews.ts'
import { RescheduleProposalDialog } from '../../chat/components/RescheduleProposalDialog.tsx'
import { ExtraCostBreakdownCard } from './ExtraCostBreakdownCard.tsx'
import { ExtraCostDialog } from './ExtraCostDialog.tsx'
import { ConfirmExtraCostPriceDialog } from './ConfirmExtraCostPriceDialog.tsx'
import { WithdrawExtraCostReasonDialog } from './WithdrawExtraCostReasonDialog.tsx'
import { LiveTaskerMap } from './LiveTaskerMap.tsx'

type Stage = 'booked' | 'working' | 'review' | 'payout' | 'rated'
// Khop dung 4 gia tri dau cua BookingStatus (truoc AWAITING_CONFIRMATION) - vong doi di
// chuyen/lam viec THAT tu 2026-10-07 (truoc do la state cuc bo "Travel", khong goi API, khong
// song sot qua reload - xem docs/PROGRESS-BOOKING-MODULE.md).
type TravelStatus = 'CONFIRMED' | 'MOVING' | 'ARRIVED' | 'WORKING'

interface PostAssignmentFlowProps {
  role: 'POSTER' | 'TASKER'
  // Dung de dieu huong sang ThanhToanTamGiuPage.tsx khi Poster bam "Nap" chi phi phat sinh
  // (them Checkpoint 10) - chi thuc su dung o nhanh POSTER (ExtraCostBreakdownCard chi hien nut
  // Nap voi viewerRole POSTER), nhung khai bao bat buoc o ca 2 ben cho don gian (Tasker truyen
  // application.taskId co san, khong dung toi).
  taskId: string
  otherName: string
  scheduledAt: string | null
  addressText: string
  lat: number
  lng: number
  chatHref: string
  winningApplicationId: string | null
  feeBaseAmount: number | null
  // Trang thai THAT cua booking (2026-10-05, mo rong 2026-10-07) - dung de khoi tao "stage"
  // dung ngay tu dau (xem useState(stage) ben duoi), KHONG bat dau luon o 'booked' nhu truoc
  // nua. COMPLETED -> 'payout', AWAITING_CONFIRMATION -> 'review', WORKING -> 'working',
  // CONFIRMED/MOVING/ARRIVED -> 'booked' (sub-stage di chuyen/da den, xem travelStatus/
  // initialTravelStatusFor ben duoi - tu 2026-10-07 CO cot DB tuong ung, khong con la hieu ung
  // UI don thuan nhu truoc).
  bookingStatus: BookingStatus
  // Goi lai sau khi 1 trong 2 hanh dong THAT (Bao da xong/Xac nhan hoan tat) thanh cong, de trang
  // cha refetch va dong bo lai danh sach/don cua minh - tuy chon vi khong phai trang cha nao cung
  // can (component van tu cap nhat "stage" cuc bo ngay khi goi API thanh cong, khong doi refetch).
  onRefresh?: () => void
  // Bao cho trang cha biet buoc mo phong hien tai de dong bo voi LifecycleTracker o header (6
  // buoc: 0 Dang viec, 1 Ghep viec, 2 Tam giu, 3 Dang thuc hien, 4 Giai ngan, 5 Danh gia - bo
  // "Dat viec" rieng 2026-10-06 vi tao booking va giu tien xay ra dong thoi trong 1 lan xac nhan;
  // "Hoan tat" doi ten/y nghia thanh "Dang thuc hien" cung dot, xem lifecycleStepFor() o
  // MyTasksPage.tsx) - khong co callback nay, tracker o header se dung im o "Tam giu"
  // (lifecycleStepFor(ASSIGNED)) suot ca luc stage mo phong o day da sang "working"/"payout"/
  // "rated". SUA LAI 2026-11-10 (bao cao nguoi dung): truoc do step 5 ("Danh gia") active ngay
  // khi vao "payout" du payout THAT (PayOS) co the con PROCESSING - khong phan biet duoc luc nao
  // "Thanh toan" THAT SU xong. Gio step 4 ("Giai ngan") GIU active cho toi khi settled=true (xem
  // getBookingPayoutStatus/isSettlementComplete), roi moi nhay sang step 5 ("Danh gia" active,
  // form danh gia cung chi mo luc nay - xem gate o duoi). Step 6 (vuot chi so cuoi, tu tick het)
  // van chi dat duoc o "rated" - CA HAI ben da danh gia xong.
  onStageChange?: (step: number) => void
}

/** Suy ra stage khoi tao tu bookingStatus THAT - xem Javadoc prop bookingStatus o tren. */
function initialStageFor(bookingStatus: BookingStatus): Stage {
  if (bookingStatus === 'COMPLETED') return 'payout'
  if (bookingStatus === 'AWAITING_CONFIRMATION') return 'review'
  if (bookingStatus === 'WORKING') return 'working'
  return 'booked'
}

/** Suy ra travelStatus khoi tao tu bookingStatus THAT - CONFIRMED/MOVING/ARRIVED deu thuoc stage 'booked'. */
function initialTravelStatusFor(bookingStatus: BookingStatus): TravelStatus {
  if (bookingStatus === 'MOVING' || bookingStatus === 'ARRIVED' || bookingStatus === 'WORKING') return bookingStatus
  return 'CONFIRMED'
}

// 'booked'/'working'/'review' cung tro ve step "Dang thuc hien" (3) - tien da duoc giu that
// ngay tu luc CONFIRMED (confirm() giu tien truoc khi luu Booking) nen "Tam giu" (2) duoc tick
// xanh ngay, khong dung lai o active cho ca 3 sub-stage nay (di chuyen/bat dau lam/cho nghiem
// thu deu la "dang thuc hien" tu goc nhin cua ca 2 ben, khong co buoc lifecycle rieng o backend).
// 'payout' -> 4 mac dinh (2026-11-01: giu buoc "Giai ngan" lam active ngay sau khi vao stage
// nay). SUA LAI 2026-11-10 (bao cao nguoi dung) - khong con dung co dinh nua: xem
// stepForPayoutStage() ben duoi, chi nhay sang 5 ("Danh gia" active) khi payout THAT (PayOS) da
// settled=true, tranh tick nham "Giai ngan" done luc PayOS con PROCESSING.
// 'rated' -> 6 (vuot chi so buoc cuoi 5): CA HAI ben da cong khai danh gia, LifecycleTracker tu
// tick het moi buoc ke ca "Danh gia" - khop lifecycleStepFor(CLOSED) o MyTasksPage.tsx.
const STAGE_STEP: Record<Stage, number> = { booked: 3, working: 3, review: 3, payout: 4, rated: 6 }

/** Step 4 ("Giai ngan") chi tick done/chuyen step 5 ("Danh gia" active) khi payout THAT settled. */
function stepForPayoutStage(stage: Stage, settled: boolean): number {
  if (stage === 'payout') return settled ? 5 : 4
  return STAGE_STEP[stage]
}

const RATE_TAGS: Record<'POSTER' | 'TASKER', string[]> = {
  POSTER: ['Đúng giờ', 'Báo giá rõ trước khi làm', 'Làm việc cẩn thận', 'Dọn dẹp sạch sẽ'],
  TASKER: ['Mô tả việc đúng thực tế', 'Nghiệm thu nhanh', 'Thanh toán đúng hạn', 'Dễ trao đổi'],
}

function formatClockTime(iso: string | null) {
  if (!iso) return 'giờ đã hẹn'
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/** Nhan ngay cho the so sanh gio trong card de xuat doi gio - "Hom nay"/"Ngay mai" neu trung, khong thi "dd/mm". */
function formatDayLabel(iso: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const dateText = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  if (sameDay(date, today)) return `Hôm nay ${dateText}`
  if (sameDay(date, tomorrow)) return `Ngày mai ${dateText}`
  return dateText
}

/**
 * Giao dien toan bo doan SAU KHI GIAO VIEC (task.status === ASSIGNED): dang di chuyen/lam ->
 * nghiem thu -> giai ngan -> danh gia hai chieu. Tu 2026-10-05 (quyet dinh nguoi dung, xem
 * docs/PROGRESS-BOOKING-MODULE.md) 2 buoc "Bao da xong"/"Xac nhan hoan tat" la hanh dong THAT.
 * Tu 2026-10-07 (3 dot lien tiep, cung quyet dinh nguoi dung): (1) "Bat dau di chuyen"/"Toi da
 * den noi"/"Bat dau lam" THAT (startBookingMoving()/markBookingArrived()/startBookingWorking())
 * - Poster thay vi tri Tasker live qua WebSocket (LiveTaskerMap.tsx) va nhan SYSTEM message qua
 * Chat cho moi moc, xem travelStatus/initialTravelStatusFor. Tu 2026-10-14 (yeu cau nguoi dung),
 * bo nut "Bat dau lam" rieng khoi UI - Tasker bam "Toi da den noi" la handleMarkArrived() noi
 * tiep thang sang startBookingWorking() luon (van goi du ca 2 API/SYSTEM message, chi khong con
 * dung lai man hinh ARRIVED cho Tasker bam them 1 nut), xem Javadoc handleMarkArrived(). (2) "Xac
 * nhan hoan tat" giai ngan
 * THAT trong cung luoc goi (EscrowHoldStatus HELD -> RELEASED, xem releaseResult); (3) danh gia
 * hai chieu THAT qua module Review (xem reviewPair, api/reviews.ts) - khong con buoc nao mo
 * phong trong component nay nua. PHAN THAT KHAC: ExtraCostBreakdownCard (duyet/tu choi/thu
 * hoi/nap them chi phi phat sinh) va dieu huong sang Tin nhan/Chi duong (DirectionsModal, dung
 * thuc VietMap routing). Dung chung cho ca TaskDetailPage.tsx (Poster) va
 * TaskerJobDetailPage.tsx (Tasker) de khong viet 2 lan cung 1 state machine - moi ben chi thay
 * doi copy/nut theo vai tro cua minh, logic giu nguyen mot noi.
 *
 * Khong con thiet ke bat doi xung/nut ghost "minh hoa" nao nua (het tu dot 2026-10-07) - moi
 * buoc deu la hanh dong THAT cua dung 1 ben, ben con lai thay cap nhat qua ban do live
 * (LiveTaskerMap, chi luc MOVING), SYSTEM message trong Chat, hoac tai lai du lieu (reviewPair)
 * khi can, khong can nut "xem truoc" nao mo phong thay cho hanh dong cua nguoi khac. Tu cung
 * dot 2026-10-07 (bo sung), useBookingStatusSocket() dam bao ca "the trang thai" (travelStatus/
 * stage), khong chi tin nhan Chat, cung tu cap nhat ngay cho ben khong hanh dong - truoc do phai
 * tai lai trang moi thay duoc.
 */
export function PostAssignmentFlow({
  role, taskId, otherName, scheduledAt, addressText, lat, lng, chatHref, winningApplicationId, feeBaseAmount,
  bookingStatus, onRefresh, onStageChange,
}: PostAssignmentFlowProps) {
  const navigate = useNavigate()
  const isPoster = role === 'POSTER'
  const viewerAccountId = useAuthStore((s) => s.session?.account.id)
  const [stage, setStage] = useState<Stage>(() => initialStageFor(bookingStatus))
  const [completing, setCompleting] = useState(false)

  // Thanh toan THAT (PayOS) da settled chua (2026-11-10, bao cao nguoi dung) - khop
  // BookingPayoutStatusResponse.java, dung chung cho CA HAI payment method (FULL_ESCROW: payout
  // COMPLETED; FEE_ONLY_ESCROW: nghia vu phi PAID - xem Javadoc BookingFacade.isSettlementComplete).
  // Khoi tao settled=true cho 'rated' (review da gui tu truoc chi co the xay ra sau khi settled,
  // xem gate SETTLEMENT_NOT_COMPLETE o BE) de khong hien nham thong diep "dang xu ly" khi tai lai
  // trang o stage nay truoc khi fetch xong.
  const [payoutStatus, setPayoutStatus] = useState<BookingPayoutStatusResponse | null>(null)
  const settled = stage === 'rated' || payoutStatus?.settled === true
  const payoutPollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    if (!winningApplicationId || stage !== 'payout') {
      setPayoutStatus(null)
      return
    }
    getBookingPayoutStatus(winningApplicationId).then(setPayoutStatus).catch(() => {})
  }, [winningApplicationId, stage])
  // Poll 5s cho toi khi settled - cung pattern voi ThanhToanTamGiuPage.tsx (giam dong bo PayOS
  // khong co webhook payout, chi co reconciliation job dinh ky, xem Javadoc PaymentWithdrawReconciliationJob).
  useEffect(() => {
    if (stage !== 'payout' || settled || !winningApplicationId) {
      if (payoutPollRef.current) clearInterval(payoutPollRef.current)
      return
    }
    payoutPollRef.current = setInterval(() => {
      getBookingPayoutStatus(winningApplicationId).then(setPayoutStatus).catch(() => {})
    }, 5000)
    return () => { if (payoutPollRef.current) clearInterval(payoutPollRef.current) }
  }, [stage, settled, winningApplicationId])

  useEffect(() => { onStageChange?.(stepForPayoutStage(stage, settled)) }, [stage, settled, onStageChange])
  // Vong doi di chuyen/lam viec THAT (2026-10-07) - khoi tao tu bookingStatus THAT, cap nhat lai
  // tu ket qua tra ve cua tung API ngay khi thanh cong (khong doi onRefresh de tranh giao dien
  // dung hinh), cung pattern voi handleReportDone/handleConfirmCompletion ben duoi.
  const [travelStatus, setTravelStatus] = useState<TravelStatus>(() => initialTravelStatusFor(bookingStatus))
  const [travelBusy, setTravelBusy] = useState(false)
  // Tasker gui vi tri live qua GPS trinh duyet chi trong luc dang MOVING (dang tren duong di) -
  // het y nghia sau khi da ARRIVED, xem Javadoc useGeolocationReporter.
  useGeolocationReporter(!isPoster ? winningApplicationId : null, !isPoster && travelStatus === 'MOVING')
  // Nghe thay doi trang thai qua WebSocket (2026-10-07) - de BEN KHONG HANH DONG (vd Poster khi
  // Tasker bam "Bat dau di chuyen") thay ngay the trang thai/ban do live doi theo, KHONG can tai
  // lai trang nhu truoc (truoc do chi co SYSTEM message trong Chat la realtime, xem Javadoc
  // useBookingStatusSocket). Ap dung cho CA HAI vai tro - ben tu hanh dong nhan lai dung gia tri
  // minh vua tu cap nhat (vo hai, chi trung lap), ben kia nhan duoc cap nhat THAT lan dau tien.
  useBookingStatusSocket({
    applicationId: winningApplicationId,
    onStatusChange: (ping) => {
      setTravelStatus(initialTravelStatusFor(ping.status))
      setStage(initialStageFor(ping.status))
      onRefresh?.()
    },
  })
  // Ket qua giai ngan THAT (2026-10-07) - chi khac null ngay sau khi CHINH session nay goi
  // confirmApplicationCompletion() thanh cong (vd Poster vua bam "Xac nhan hoan tat"). Ben
  // khong goi (vd Tasker, hoac Poster sau khi tai lai trang) khong co gia tri nay - dung uoc
  // luong client-side ben duoi (fee/net), ve toan hoc TRUNG KHOP voi so backend da tinh vi dung
  // cung cong thuc (lam tron xuong tren requiredTotal = heldAmount that luc giai ngan).
  const [releaseResult, setReleaseResult] = useState<{ platformFee: number; taskerNetAmount: number } | null>(null)
  const [showDirections, setShowDirections] = useState(false)
  // Nut "Doi gio" canh nut Nhan {otherName} (2026-10-11, yeu cau nguoi dung) - lam tat mo thang
  // toi RescheduleProposalDialog dung chung voi composer o InboxPage.tsx thay vi phai vao Tin
  // nhan truoc. Gate y het BE (BookingFacadeImpl.proposeReschedule: taskStatus == ASSIGNED),
  // chi hien trong sub-stage CONFIRMED (chua di chuyen) - xem JSX ben duoi.
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false)
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false)
  // Nut "Huy lich hen" (tinh nang moi 2026-11-11, yeu cau nguoi dung) - chi Poster, chi sub-stage
  // CONFIRMED (chua di chuyen, khop gate BookingFacadeImpl.cancelByPoster() yeu cau status ==
  // CONFIRMED). Khong tu tinh/disable theo cua so 6h o day - de BE la nguon su that duy nhat
  // (tranh lech dong ho client), loi 409 hien qua CancelBookingDialog.
  const [cancelBookingDialogOpen, setCancelBookingDialogOpen] = useState(false)

  const handleCreateRescheduleProposal = (proposedTimeIso: string, note: string) => {
    if (!winningApplicationId) return
    setRescheduleSubmitting(true)
    createRescheduleProposal(winningApplicationId, proposedTimeIso, note || undefined)
      .then((message) => {
        setRescheduleDialogOpen(false)
        setPendingReschedule(message)
        useToastStore.getState().pushToast('success', 'Đã gửi đề xuất đổi lịch.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi đề xuất đổi lịch thất bại, thử lại sau.'))
      .finally(() => setRescheduleSubmitting(false))
  }

  // Card thong bao "de xuat doi gio" o dau trang (2026-10-18, yeu cau nguoi dung) - ca Poster lan
  // Tasker deu thay ngay khi co 1 de xuat RESCHEDULE_PROPOSAL dang cho, khong con phai mo Tin nhan
  // moi biet. Khoi tao tu REST (nap trang/F5), sau do nhan cap nhat qua
  // useRescheduleProposalSocket - xem Javadoc hook do.
  const [pendingReschedule, setPendingReschedule] = useState<ChatMessageResponse | null>(null)
  const [rescheduleActionBusy, setRescheduleActionBusy] = useState(false)

  useEffect(() => {
    if (!winningApplicationId) { setPendingReschedule(null); return }
    getPendingRescheduleProposal(winningApplicationId).then(setPendingReschedule).catch(() => setPendingReschedule(null))
  }, [winningApplicationId])

  useRescheduleProposalSocket({
    applicationId: winningApplicationId,
    onProposalChange: (message) => setPendingReschedule(message.proposalStatus === 'PROPOSED' ? message : null),
  })

  const handleAcceptReschedule = () => {
    if (!winningApplicationId || !pendingReschedule) return
    setRescheduleActionBusy(true)
    acceptRescheduleProposal(winningApplicationId, pendingReschedule.id)
      .then(() => {
        setPendingReschedule(null)
        useToastStore.getState().pushToast('success', 'Đã đồng ý đổi lịch.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Đồng ý đổi lịch thất bại, thử lại sau.'))
      .finally(() => setRescheduleActionBusy(false))
  }

  const handleRejectReschedule = () => {
    if (!winningApplicationId || !pendingReschedule) return
    setRescheduleActionBusy(true)
    rejectRescheduleProposal(winningApplicationId, pendingReschedule.id)
      .then(() => {
        setPendingReschedule(null)
        useToastStore.getState().pushToast('success', 'Đã từ chối đề xuất đổi lịch.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Từ chối đề xuất thất bại, thử lại sau.'))
      .finally(() => setRescheduleActionBusy(false))
  }

  const handleWithdrawReschedule = () => {
    if (!winningApplicationId || !pendingReschedule) return
    setRescheduleActionBusy(true)
    withdrawRescheduleProposal(winningApplicationId, pendingReschedule.id)
      .then(() => {
        setPendingReschedule(null)
        useToastStore.getState().pushToast('success', 'Đã thu hồi đề xuất đổi lịch.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Thu hồi đề xuất thất bại, thử lại sau.'))
      .finally(() => setRescheduleActionBusy(false))
  }

  const handleStartMoving = () => {
    if (!winningApplicationId) return
    setTravelBusy(true)
    startBookingMoving(winningApplicationId)
      .then(() => {
        setTravelStatus('MOVING')
        useToastStore.getState().pushToast('success', 'Bạn đã bắt đầu di chuyển, vị trí của bạn sẽ được chia sẻ trực tiếp với người đăng.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Bắt đầu di chuyển thất bại, thử lại sau.'))
      .finally(() => setTravelBusy(false))
  }

  const handleStartWorking = () => {
    if (!winningApplicationId) return
    setTravelBusy(true)
    startBookingWorking(winningApplicationId)
      .then(() => { setTravelStatus('WORKING'); setStage('working'); onRefresh?.() })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Bắt đầu làm thất bại, thử lại sau.'))
      .finally(() => setTravelBusy(false))
  }

  // Tu 2026-10-14 (yeu cau nguoi dung): bo nut "Bat dau lam" rieng - bam "Toi da den noi" la noi
  // tiep thang sang startBookingWorking() luon, khong dung lai o sub-stage ARRIVED cho Tasker bam
  // them 1 nut nua. Van goi markBookingArrived() truoc (giu nguyen SYSTEM message "da den noi"
  // cho Poster/Chat, xem taskerArrived() o TaskApplicationService) roi noi tiep startBookingWorking()
  // ngay trong cung handler - KHONG set travelStatus('ARRIVED') xen giua de UI khong flash qua
  // sub-stage ARRIVED (xem JSX ben duoi, da bo nhanh hien thi ARRIVED rieng cho Tasker).
  const handleMarkArrived = () => {
    if (!winningApplicationId) return
    setTravelBusy(true)
    markBookingArrived(winningApplicationId)
      .then(() => startBookingWorking(winningApplicationId))
      .then(() => { setTravelStatus('WORKING'); setStage('working'); onRefresh?.() })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Báo đã đến nơi thất bại, thử lại sau.'))
      .finally(() => setTravelBusy(false))
  }

  // Luoi an toan: neu chain tren bi dut giua chung (vd mat mang sau khi markArrived thanh cong
  // nhung truoc khi startWorking kip goi) thi bookingStatus THAT o backend dung lai o ARRIVED -
  // lan tai trang sau (hoac socket ping) se khoi tao/cap nhat travelStatus ve 'ARRIVED', khong con
  // nut nao de Tasker tu bam tiep (da bo o JSX) nen tu dong goi lai startBookingWorking() o day de
  // tu phuc hoi, khong de Tasker ket ket o giua.
  useEffect(() => {
    if (!isPoster && travelStatus === 'ARRIVED' && winningApplicationId && !travelBusy) {
      handleStartWorking()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travelStatus, isPoster, winningApplicationId])
  // Ty le phi nen tang doc tu /system-parameters (khong hardcode) - dung de tinh "giai ngan"
  // minh hoa o day, giong cach TaskCandidatesPage.tsx/TaskerJobsPage.tsx da lam.
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)

  useEffect(() => {
    getSystemParameters().then((p) => setPlatformFeeRate(p.platformFeeRate)).catch(() => { /* giu null, an phan phi khi chua tai duoc */ })
  }, [])

  // Chi phi phat sinh - port nguyen logic tu TaskDetailDialog cu (truoc khi tach
  // PostAssignmentFlow ra dung chung).
  const [extraCostSummary, setExtraCostSummary] = useState<ExtraCostMoneySummaryResponse | null>(null)
  const [extraCostActionBusyId, setExtraCostActionBusyId] = useState<string | null>(null)

  const refreshExtraCostSummary = () => {
    if (!winningApplicationId) { setExtraCostSummary(null); return }
    getExtraCostSummary(winningApplicationId).then(setExtraCostSummary).catch(() => setExtraCostSummary(null))
  }
  useEffect(refreshExtraCostSummary, [winningApplicationId])

  // Luong "tra tien mat" (quyet dinh nguoi dung 2026-10-15) - FEE_ONLY_ESCROW tu day KHONG con giu
  // gi qua PayOS luc giao viec nua, nen cac doan copy "da tam giu"/"giai ngan" o duoi day deu SAI
  // cho payment method nay. Suy paymentMethod tu extraCostSummary (co san, khong can prop rieng).
  const paymentMethod = extraCostSummary?.paymentMethod ?? 'FULL_ESCROW'
  const isCash = paymentMethod === 'FEE_ONLY_ESCROW'

  // Nghia vu nop phi nen tang (chi Tasker can xem/thanh toan) - tai lai khi vua vao stage
  // 'payout'/'rated' (nghiem thu xong) va la booking tien mat, cung dieu kien voi reviewPair o
  // duoi. Poster khong goi (khong phai nguoi tra khoan nay).
  const [feeObligation, setFeeObligation] = useState<PlatformFeeObligationSummary | null>(null)
  const [feeObligationBusy, setFeeObligationBusy] = useState(false)
  useEffect(() => {
    if (isPoster || !winningApplicationId || !isCash || (stage !== 'payout' && stage !== 'rated')) return
    getPlatformFeeObligation(winningApplicationId).then(setFeeObligation).catch(() => setFeeObligation(null))
  }, [isPoster, winningApplicationId, isCash, stage])

  const handlePayPlatformFee = () => {
    if (!winningApplicationId) return
    setFeeObligationBusy(true)
    requestPlatformFeeObligationCheckoutLink(winningApplicationId)
      .then((obligation) => {
        setFeeObligation(obligation)
        if (obligation?.checkoutUrl) window.open(obligation.checkoutUrl, '_blank')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không tạo được link thanh toán, thử lại sau.'))
      .finally(() => setFeeObligationBusy(false))
  }

  // Realtime (2026-10-14, yeu cau nguoi dung) - ben KHONG hanh dong (vd Poster khi Tasker vua
  // dang 1 batch moi, hoac Tasker khi Poster vua duyet/tu choi/nap) thay summary moi ngay, khong
  // can tai lai trang. Cung pattern voi useBookingStatusSocket o tren: nhan nguyen
  // ExtraCostMoneySummaryResponse tu server, khong phai tu goi lai REST.
  useExtraCostSocket({ applicationId: winningApplicationId, onSummaryChange: setExtraCostSummary })

  const runExtraCostAction = (batchId: string, action: Promise<ExtraCostMoneySummaryResponse>, failMessage: string) => {
    setExtraCostActionBusyId(batchId)
    action
      .then(setExtraCostSummary)
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : failMessage))
      .finally(() => setExtraCostActionBusyId(null))
  }

  // Tasker (role nay khong co man hinh chat nhung o PostAssignmentFlow) mo 2 modal "Xac nhan gia
  // thuc te"/"Huy khoan nay" (mo hinh khoang gia + xac nhan, them 2026-10-31) - tra dung
  // ExtraCostBatch day du (co id tung khoan) tu extraCostSummary.approvedBatches theo batchId,
  // giong cach InboxPage.tsx lam (chat DTO khong mang item id, nhung o day khong co chat DTO nen
  // chi can tra truc tiep tu summary).
  const [confirmPriceBatchId, setConfirmPriceBatchId] = useState<string | null>(null)
  const [confirmPriceBusy, setConfirmPriceBusy] = useState(false)
  const [withdrawReasonBatchId, setWithdrawReasonBatchId] = useState<string | null>(null)
  const [withdrawReasonBusy, setWithdrawReasonBusy] = useState(false)
  const confirmPriceBatch = extraCostSummary?.approvedBatches.find((b) => b.id === confirmPriceBatchId) ?? null
  const withdrawReasonBatch = extraCostSummary?.approvedBatches.find((b) => b.id === withdrawReasonBatchId) ?? null

  const handleSubmitConfirmPrice = (items: ConfirmExtraCostItemPrice[]) => {
    if (!winningApplicationId || !confirmPriceBatchId) return
    setConfirmPriceBusy(true)
    confirmExtraCostPrice(winningApplicationId, confirmPriceBatchId, items)
      .then((summary) => {
        setExtraCostSummary(summary)
        setConfirmPriceBatchId(null)
        useToastStore.getState().pushToast('success', 'Đã xác nhận giá thực tế.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Xác nhận giá thất bại, thử lại sau.'))
      .finally(() => setConfirmPriceBusy(false))
  }

  const handleSubmitWithdrawReason = (reason: { reasonCode: ExtraCostWithdrawReason; reasonNote?: string }) => {
    if (!winningApplicationId || !withdrawReasonBatchId) return
    setWithdrawReasonBusy(true)
    withdrawExtraCostBatch(winningApplicationId, withdrawReasonBatchId, reason)
      .then((summary) => {
        setExtraCostSummary(summary)
        setWithdrawReasonBatchId(null)
        useToastStore.getState().pushToast('success', 'Đã huỷ khoản chi phí phát sinh.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Huỷ thất bại, thử lại sau.'))
      .finally(() => setWithdrawReasonBusy(false))
  }

  // Dung de hien banner "de xuat cho duyet" rieng cho Poster o sub-stage 'working' (xem JSX ben
  // duoi) - nhan lai dung batch dang PENDING tu extraCostSummary, khong tao state rieng.
  const pendingExtraCost = extraCostSummary?.pendingBatch ?? null
  const pendingExtraCostLabel = pendingExtraCost
    ? (pendingExtraCost.items.length === 1 ? pendingExtraCost.items[0].name : `${pendingExtraCost.items.length} khoản`)
    : ''

  // Nut "Chi phí phát sinh" canh "Báo đã xong" o sub-stage 'working' (2026-10-14, yeu cau nguoi
  // dung) - mo thang ExtraCostDialog (dung chung voi InboxPage.tsx, xem Javadoc do) thay vi bat
  // Tasker phai vao Tin nhan truoc. CHI Tasker thay (dung cung dieu kien voi composer o
  // InboxPage.tsx: paymentMethod = FULL_ESCROW VA khong co batch nao dang PENDING), xem JSX ben
  // duoi.
  const [extraCostDialogOpen, setExtraCostDialogOpen] = useState(false)
  const [extraCostSubmitting, setExtraCostSubmitting] = useState(false)

  const handleSubmitExtraCost = (note: string | undefined, items: ExtraCostItemInput[]) => {
    if (!winningApplicationId) return
    setExtraCostSubmitting(true)
    submitExtraCostBatch(winningApplicationId, note, items)
      .then((summary) => {
        setExtraCostSummary(summary)
        setExtraCostDialogOpen(false)
        useToastStore.getState().pushToast('success', 'Đã đăng chi phí phát sinh.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Đăng chi phí phát sinh thất bại, thử lại sau.'))
      .finally(() => setExtraCostSubmitting(false))
  }

  // 2 hanh dong THAT duy nhat cua vong doi hoan tat (2026-10-05) - chuyen "stage" cuc bo ngay khi
  // API thanh cong (khong doi onRefresh tra ve de tranh giao dien dung hinh), roi goi onRefresh()
  // (neu co) de trang cha dong bo lai danh sach/don cua minh cho lan tai trang sau.
  const handleReportDone = () => {
    if (!winningApplicationId) return
    setCompleting(true)
    reportApplicationDone(winningApplicationId)
      .then(() => { setStage('review'); onRefresh?.() })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Báo đã xong thất bại, thử lại sau.'))
      .finally(() => setCompleting(false))
  }

  const handleConfirmCompletion = () => {
    if (!winningApplicationId) return
    setCompleting(true)
    confirmApplicationCompletion(winningApplicationId)
      .then((summary) => {
        if (summary.platformFee != null && summary.taskerNetAmount != null) {
          setReleaseResult({ platformFee: summary.platformFee, taskerNetAmount: summary.taskerNetAmount })
        }
        setStage('payout')
        onRefresh?.()
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Xác nhận hoàn tất thất bại, thử lại sau.'))
      .finally(() => setCompleting(false))
  }

  // feeBaseAmount/requiredTotal/confirmedExtraTotal doc tu ExtraCostMoneySummaryResponse THAT khi
  // co (winningApplicationId ton tai). fee/net uu tien so THAT tu releaseResult (chinh session
  // nay vua goi confirmApplicationCompletion()) - fallback ve uoc luong client-side (cung cong
  // thuc lam tron xuong voi backend) khi chua co, vd ben khong hanh dong hoac sau khi tai lai
  // trang (2026-10-07, thay cho mo phong setTimeout cu).
  const feeBase = extraCostSummary?.feeBaseAmount ?? feeBaseAmount ?? 0
  const requiredTotal = extraCostSummary?.requiredTotal ?? (feeBase + (extraCostSummary?.confirmedExtraTotal ?? 0))
  const estimatedFee = platformFeeRate != null ? Math.floor(requiredTotal * platformFeeRate) : null
  const fee = releaseResult?.platformFee ?? estimatedFee
  const net = releaseResult?.taskerNetAmount ?? (fee != null ? requiredTotal - fee : null)

  // Danh gia hai chieu THAT (2026-10-07, module Review toi gian) - tai lai cap danh gia moi khi
  // vao stage 'payout' (hoac da 'rated' tu dau, xem initialStageFor), KHONG con la state cuc bo
  // nhu truoc. "theirs" chi khac null khi CA HAI ben da gui (ReviewVisibilityStatus.PUBLISHED).
  const [reviewPair, setReviewPair] = useState<ReviewPairResponse | null>(null)
  const [score, setScore] = useState(0)
  const [tags, setTags] = useState<string[]>([])
  const [text, setText] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const rated = reviewPair?.mine != null
  const lowScore = score > 0 && score < 3
  const cantRate = score === 0 || (lowScore && !text.trim())
  const otherFirst = otherName.split(' ').pop() ?? otherName
  const toggleTag = (tag: string) => setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))

  useEffect(() => {
    if (!winningApplicationId || (stage !== 'payout' && stage !== 'rated')) return
    getReviews(winningApplicationId).then(setReviewPair).catch(() => { /* giu null, an phan danh gia khi chua tai duoc */ })
  }, [winningApplicationId, stage])

  // Nghe tin hieu "danh gia vua doi" qua WebSocket (2026-10-07) - de BEN DA GUI TRUOC DO (dang
  // dung im o the "cho doi phuong") biet ngay khi danh gia duoc CONG KHAI CA HAI, khong can tai
  // lai trang nhu truoc, xem Javadoc useReviewsSocket.
  useReviewsSocket({
    applicationId: winningApplicationId,
    onReviewsChanged: () => {
      if (!winningApplicationId) return
      getReviews(winningApplicationId).then(setReviewPair).catch(() => { /* giu nguyen reviewPair cu neu loi tam thoi */ })
    },
  })

  // CA HAI ben da tung cong khai danh gia tu truoc (vd tai lai trang, hoac socket bao doi phuong
  // vua gui xong) - chuyen thang sang stage 'rated' (step 6, het active) de header
  // LifecycleTracker dong bo dung buoc. Dung "theirs" (chi khac null khi PUBLISHED, tuc CA HAI da
  // gui - xem ReviewFacadeImpl.submit()), KHONG dung "mine" - mot minh minh da danh gia van phai
  // dung o stage 'payout' (step 5, "Danh gia" active, chua tick).
  useEffect(() => {
    if (reviewPair?.theirs != null) setStage('rated')
  }, [reviewPair])

  const handleSubmitReview = () => {
    if (!winningApplicationId) return
    // Tu V65, tag nhanh (RATE_TAGS) gui RIENG qua tags[] (khong con gop vao comment tu do nua) -
    // de hien thi lai duoc dang badge thay vi doan text, xem ReviewRow/tags ben duoi.
    const comment = text.trim() || undefined
    setReviewSubmitting(true)
    submitReview(winningApplicationId, score, comment, tags)
      .then(() => getReviews(winningApplicationId))
      .then((pair) => {
        setReviewPair(pair)
        // Chi chuyen stage 'rated' (step 6) neu doi phuong CUNG da gui tu truoc (tuc minh la
        // nguoi gui sau, danh gia vua duoc cong khai ca hai ngay luc nay). Neu minh la nguoi gui
        // truoc, giu nguyen stage 'payout' (step 5, van active) - useEffect o tren se tu chuyen
        // sang 'rated' sau khi doi phuong gui, qua tin hieu useReviewsSocket ben duoi.
        if (pair.theirs != null) setStage('rated')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi đánh giá thất bại, thử lại sau.'))
      .finally(() => setReviewSubmitting(false))
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Card thong bao "de xuat doi gio" o DAU trang (2026-10-18, yeu cau nguoi dung) - hien cho
          CA HAI ben ngay khi co 1 de xuat RESCHEDULE_PROPOSAL dang cho (xem pendingReschedule o
          tren), an luc da sang 'payout'/'rated' (viec da hoan tat, doi lich khong con y nghia).
          Layout the gio hien tai/gio de xuat canh nhau + loi nhan (2026-10-18, tham khao mockup
          nguoi dung gui). Hanh dong Dong y/Tu choi/Thu hoi goi thang API co san, khong qua Tin
          nhan. */}
      {pendingReschedule && stage !== 'payout' && stage !== 'rated' && (
        <div
          className="flex flex-col gap-4"
          style={{
            padding: 'var(--sp-5)', background: 'var(--brand-tint)',
            border: 'var(--bw) solid var(--brand)', borderRadius: 'var(--r-lg)',
          }}
        >
          <div className="flex items-center gap-2">
            <Icon name="calendar-clock" size={20} style={{ color: 'var(--teal-700)' }} />
            <strong style={{ fontSize: 'var(--fs-body-lg)' }}>
              {pendingReschedule.senderAccountId === viewerAccountId
                ? 'Bạn đã đề xuất đổi giờ mới cho công việc'
                : `${pendingReschedule.senderName ?? otherName} đề xuất đổi giờ mới cho công việc`}
            </strong>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="flex-1"
              style={{
                padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-card)',
                border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)',
              }}
            >
              <span className="tc-label">Giờ hẹn hiện tại</span>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 700 }}>{formatClockTime(scheduledAt)}</div>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{formatDayLabel(scheduledAt)}</span>
            </div>
            <Icon name="arrow-right" size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <div
              className="flex-1"
              style={{
                padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-card)',
                border: 'var(--bw) dashed var(--brand)', borderRadius: 'var(--r-md)',
              }}
            >
              <span className="tc-label">Giờ đề xuất</span>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 700, color: 'var(--teal-700)' }}>
                {formatClockTime(pendingReschedule.proposedTime)}
              </div>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{formatDayLabel(pendingReschedule.proposedTime)}</span>
            </div>
          </div>

          {pendingReschedule.body && (
            <div
              style={{
                padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-card)',
                border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)',
              }}
            >
              <span className="tc-label">Lời nhắn của {pendingReschedule.senderName ?? otherName}</span>
              <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{pendingReschedule.body}</p>
            </div>
          )}

          <div className="flex gap-2 flex-wrap">
            {pendingReschedule.senderAccountId === viewerAccountId ? (
              <Button
                variant="ghost" size="sm" icon="undo-2" disabled={rescheduleActionBusy} onClick={handleWithdrawReschedule}
                style={{ border: 'var(--bw) solid var(--brand-strong)' }}
              >
                Thu hồi
              </Button>
            ) : (
              <>
                <Button size="sm" icon="check" disabled={rescheduleActionBusy} onClick={handleAcceptReschedule}>
                  Đồng ý đổi lịch
                </Button>
                <Button variant="secondary" size="sm" icon="x" disabled={rescheduleActionBusy} onClick={handleRejectReschedule}>
                  Từ chối
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {stage === 'booked' && (
        <Card tone="brand" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3">
            <Icon name={isPoster ? 'calendar-clock' : 'map-pin'} size={22} />
            <span className="tc-label">
              {isPoster ? (
                <>
                  {travelStatus === 'CONFIRMED' && 'Lịch hẹn sắp tới'}
                  {travelStatus === 'MOVING' && 'Tasker đang di chuyển'}
                  {travelStatus === 'ARRIVED' && 'Tasker đã đến nơi'}
                </>
              ) : (
                <>
                  {travelStatus === 'CONFIRMED' && 'Chuẩn bị lên đường'}
                  {travelStatus === 'MOVING' && 'Đang di chuyển'}
                  {travelStatus === 'ARRIVED' && 'Đã đến nơi'}
                </>
              )}
            </span>
          </div>
          {isPoster ? (
            <>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>
                {travelStatus === 'CONFIRMED' && `${otherName} sẽ đến lúc ${formatClockTime(scheduledAt)}`}
                {travelStatus === 'MOVING' && `${otherName} đang di chuyển đến chỗ làm`}
                {travelStatus === 'ARRIVED' && `${otherName} đã đến nơi`}
              </h2>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                {travelStatus === 'CONFIRMED' && (isCash
                  ? `Việc này trả tiền mặt trực tiếp ${formatVnd(feeBase)} cho tasker, hệ thống không giữ khoản này. Bạn chưa phải làm gì thêm cho đến khi tasker bắt đầu di chuyển — nếu cần đổi giờ, hãy đề xuất đổi lịch bên dưới.`
                  : `Tiền ${formatVnd(feeBase)} đã được tạm giữ. Bạn chưa phải làm gì thêm cho đến khi tasker bắt đầu di chuyển — nếu cần đổi giờ, hãy đề xuất đổi lịch bên dưới.`)}
                {travelStatus === 'MOVING' && 'Vị trí cập nhật trực tiếp trên bản đồ bên dưới.'}
                {travelStatus === 'ARRIVED' && 'Tasker đang kiểm tra tình trạng trước khi bắt đầu làm.'}
              </p>
              {travelStatus === 'MOVING' && winningApplicationId && (
                <LiveTaskerMap applicationId={winningApplicationId} destination={{ lat, lng }} />
              )}
              <div className="flex gap-3 flex-wrap items-center">
                <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>Nhắn {otherName}</Button>
                {travelStatus === 'CONFIRMED' && (
                  <Button
                    variant="ghost" icon="calendar-clock" disabled={!winningApplicationId || !!pendingReschedule}
                    onClick={() => setRescheduleDialogOpen(true)}
                    style={{ border: 'var(--bw) solid var(--brand-strong)' }}
                  >
                    Đổi giờ
                  </Button>
                )}
                {travelStatus === 'CONFIRMED' && (
                  // variant="danger" (2026-11-11, yeu cau nguoi dung: nut qua chim voi "ghost" cu,
                  // can noi bat hon vi day la hanh dong huy han, khong con duong lui) - dung cung
                  // variant voi nut xac nhan trong CancelBookingDialog.tsx de nhat quan.
                  <Button
                    variant="danger" icon="x-circle" disabled={!winningApplicationId}
                    onClick={() => setCancelBookingDialogOpen(true)}
                  >
                    Huỷ lịch hẹn
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>
                {travelStatus === 'CONFIRMED' && `Đến ${addressText} lúc ${formatClockTime(scheduledAt)}`}
                {travelStatus === 'MOVING' && 'Đang đến chỗ làm'}
                {/* ARRIVED chi la sub-stage thoang qua/luoi an toan (xem useEffect o tren) - Tasker
                    khong con dung lai man hinh nay, khong can nut rieng nua. */}
                {travelStatus === 'ARRIVED' && 'Đang bắt đầu làm…'}
              </h2>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                {travelStatus === 'CONFIRMED' && `Bạn đã được chọn và người đăng đã tạm giữ ${formatVnd(feeBase)}. Khi xuất phát, bấm "Chỉ đường" để xem tuyến đường rồi bắt đầu di chuyển.`}
                {travelStatus === 'MOVING' && 'Khi đến nơi, bấm "Tôi đã đến nơi" để bắt đầu làm luôn. Thời gian làm việc tính từ lúc này.'}
                {travelStatus === 'ARRIVED' && 'Đang chuyển sang bước làm việc, vui lòng đợi trong giây lát.'}
              </p>
              <div className="flex gap-3 flex-wrap items-center">
                {travelStatus === 'MOVING' && <Button icon="map-pin-check" disabled={travelBusy} onClick={handleMarkArrived}>Tôi đã đến nơi</Button>}
                <Button variant="secondary" icon="navigation" onClick={() => setShowDirections(true)}>
                  {travelStatus === 'CONFIRMED' ? 'Chỉ đường · Bắt đầu di chuyển' : 'Chỉ đường'}
                </Button>
                <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>Nhắn người đăng</Button>
                {travelStatus === 'CONFIRMED' && (
                  <Button
                    variant="ghost" icon="calendar-clock" disabled={!winningApplicationId || !!pendingReschedule}
                    onClick={() => setRescheduleDialogOpen(true)}
                    style={{ border: 'var(--bw) solid var(--brand-strong)' }}
                  >
                    Đổi giờ
                  </Button>
                )}
              </div>
            </>
          )}
        </Card>
      )}

      {stage === 'working' && (
        <Card tone="brand" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3">
            <Icon name="hard-hat" size={22} />
            <span className="tc-label">Đang thực hiện công việc</span>
          </div>
          <h2 style={{ fontSize: 'var(--fs-h3)' }}>{isPoster ? `${otherName} đang làm` : 'Đang làm'}</h2>
          <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
            {isPoster
              ? 'Nếu tasker gửi chi phí phát sinh, khoản đó hiện ở phần dưới — chỉ cộng vào tổng khi bạn đồng ý.'
              : 'Nếu cần thêm vật tư hoặc công ngoài thoả thuận, gửi chi phí phát sinh qua Tin nhắn trước khi tính. Khi xong, bấm "Báo đã xong".'}
          </p>
          {/* Poster + co 1 batch chi phi phat sinh dang PENDING (2026-10-14, yeu cau nguoi dung) -
              thong bao nho NAM BEN TRONG card "Dang lam" (tone brand) co dinh, KHONG thay doi
              tone/headline/mo ta cua ca card. Tu dung div thay vi Alert.jsx (DS, chi doc) tu day
              - Alert luon kem 1 Icon (hand-coins) va xep action xuong duoi children, nguoi dung
              muon bo han icon, chu mau den (khong phai amber-700), va nut nho/bot noi bat
              (size="sm" variant="secondary" thay vi mac dinh). Chi con giu lai background/border/
              radius cua tone="money" (copy tu TONES.money trong Alert.jsx) de van nhan ra duoc
              day la thong bao ve tien. Nut dieu huong sang chat (navigate(chatHref)) - CHUA duyet
              duoc ngay tai day vi ExtraCostBreakdownCard ben duoi cung dang dung
              onViewPendingInChat cho sub-stage nay (xem Javadoc the do), giu dong bo 1 noi duy
              nhat xu ly Dong y/Tu choi THAT. */}
          {isPoster && pendingExtraCost && (
            <div
              className="flex items-center justify-between gap-3 flex-wrap"
              style={{
                padding: 'var(--sp-4)', background: 'var(--money-tint)',
                border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)',
              }}
            >
              <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--amber-700)' }}>
                {otherName} đề xuất thêm {formatVnd(pendingExtraCost.totalMinAmount)} – {formatVnd(pendingExtraCost.totalMaxAmount)} {pendingExtraCostLabel}
              </strong>
              <Button size="sm" variant="secondary" icon="clipboard-list" onClick={() => navigate(chatHref)}>
                Xem &amp; duyệt đề xuất
              </Button>
            </div>
          )}
          <div className="flex gap-3 flex-wrap items-center">
            <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>
              {isPoster ? `Nhắn ${otherName}` : 'Nhắn người đăng'}
            </Button>
            {/* Cung dieu kien voi nut "Chi phí phát sinh" trong composer cua InboxPage.tsx: CHI
                Tasker thay, CHI khi paymentMethod = FULL_ESCROW (FEE_ONLY_ESCROW da thanh toan
                92% ngoai he thong tu dau), va khong co batch nao dang PENDING cho duyet. */}
            {!isPoster && extraCostSummary?.paymentMethod === 'FULL_ESCROW' && (
              <Button
                variant="secondary" icon="receipt" disabled={!!extraCostSummary.pendingBatch || !winningApplicationId}
                onClick={() => setExtraCostDialogOpen(true)}
              >
                Chi phí phát sinh
              </Button>
            )}
            {!isPoster && (
              <Button icon="check" disabled={completing || !winningApplicationId} onClick={handleReportDone}>
                Báo đã xong
              </Button>
            )}
          </div>
        </Card>
      )}

      {stage === 'review' && (
        <Card tone="money" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3">
            <Icon name="clipboard-check" size={22} />
            <span className="tc-label">{isPoster ? 'Cần bạn nghiệm thu' : 'Đang chờ nghiệm thu'}</span>
          </div>
          {isPoster ? (
            <>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>{otherName} báo đã xong · kiểm tra và nghiệm thu</h2>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                {isCash
                  ? `Việc này trả tiền mặt trực tiếp, hệ thống không giữ gì để giải ngân. Khi bạn xác nhận hoàn tất, tasker sẽ tự nộp phí nền tảng cho TaskConnect. Nếu có vấn đề, hãy nhắn trước khi xác nhận.`
                  : `Khi bạn xác nhận, ${formatVnd(requiredTotal)} được giải ngân cho tasker. Nếu có vấn đề, hãy nhắn trước khi xác nhận.`}
              </p>
              <div className="flex gap-3 flex-wrap items-center">
                <Button icon="check" disabled={completing} onClick={handleConfirmCompletion}>
                  {isCash ? 'Xác nhận hoàn tất' : `Xác nhận hoàn tất · trả ${formatVnd(requiredTotal)}`}
                </Button>
                <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>Nhắn {otherName}</Button>
              </div>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>Chờ người đăng nghiệm thu</h2>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                Bạn đã báo xong, đang chờ người đăng kiểm tra và xác nhận hoàn tất.
              </p>
              <div className="flex gap-3 flex-wrap items-center">
                <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>Nhắn người đăng</Button>
              </div>
            </>
          )}
        </Card>
      )}

      {(stage === 'payout' || stage === 'rated') && !isCash && (
        <Card tone="money" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3 flex-wrap">
            <Icon name="badge-check" size={22} />
            <span className="tc-label" style={{ flex: 1 }}>Giải ngân</span>
            <StatusPill status={settled ? 'RELEASED' : payoutStatus?.withdrawStatus === 'FAILED' ? 'FAILED' : 'PENDING'} />
          </div>
          <h2 style={{ fontSize: 'var(--fs-h3)' }}>
            {settled
              ? (isPoster ? `Đã giải ngân cho ${otherName}` : `${net != null ? formatVnd(net) : ''} đã chuyển về ngân hàng của bạn`)
              : (isPoster ? `Đang chuyển tiền cho ${otherName}` : 'Đang chuyển khoản qua PayOS…')}
          </h2>
          <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
            {settled
              ? (isPoster
                  ? `Bạn đã trả đủ ${formatVnd(requiredTotal)}. Việc đã xong về mặt thanh toán.`
                  : 'Tiền công đã chuyển về tài khoản ngân hàng đã liên kết - xem chi tiết ở Thu nhập của tôi.')
              : 'Hệ thống đang xác nhận khoản chi trả qua PayOS, thường mất vài phút. Đánh giá sẽ mở sau khi khoản này hoàn tất.'}
          </p>
          {!isPoster && settled && (
            <div className="flex gap-3 flex-wrap">
              <Button variant="money" icon="hand-coins" onClick={() => navigate('/thu-nhap')}>Xem thu nhập</Button>
            </div>
          )}
        </Card>
      )}

      {/* Luong "tra tien mat" (quyet dinh nguoi dung 2026-10-15) - thay cho the "Giai ngan" o tren
          (khong ap dung vi khong co gi de giai ngan), hien nghia vu Tasker tu nop phi nen tang
          cho TaskConnect sau khi Poster nghiem thu xong. CHI Tasker thay (Poster da tra het bang
          tien mat truc tiep, khong lien quan khoan nay). */}
      {(stage === 'payout' || stage === 'rated') && isCash && !isPoster && (
        <Card tone="money" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3 flex-wrap">
            <Icon name="receipt" size={22} />
            <span className="tc-label" style={{ flex: 1 }}>Phí nền tảng</span>
            {feeObligation && <StatusPill status={feeObligation.status === 'PAID' ? 'RELEASED' : feeObligation.status === 'OVERDUE' ? 'FAILED' : 'PENDING'} />}
          </div>
          {feeObligation && feeObligation.status !== 'PAID' ? (
            <>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>Bạn cần tự nộp {formatVnd(feeObligation.amount)}</h2>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                {feeObligation.status === 'OVERDUE'
                  ? `Đã quá hạn (${new Date(feeObligation.dueAt).toLocaleString('vi-VN')}) - bạn sẽ không nhận được việc mới cho đến khi nộp xong.`
                  : `Hạn nộp: ${new Date(feeObligation.dueAt).toLocaleString('vi-VN')}. Việc này trả tiền mặt trực tiếp nên bạn tự nộp phần phí nền tảng cho TaskConnect.`}
              </p>
              <div className="flex gap-3 flex-wrap">
                <Button variant="money" icon="credit-card" disabled={feeObligationBusy} onClick={handlePayPlatformFee}>
                  {feeObligationBusy ? 'Đang tạo link…' : `Thanh toán ${formatVnd(feeObligation.amount)}`}
                </Button>
              </div>
            </>
          ) : feeObligation?.status === 'PAID' ? (
            <h2 style={{ fontSize: 'var(--fs-h3)' }}>Đã nộp đủ phí nền tảng {formatVnd(feeObligation.amount)}</h2>
          ) : (
            <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Đang tải…</p>
          )}
        </Card>
      )}

      {/* Phia Poster: TaskDetailPage.tsx da co the "Tong ban phai tra" rieng o sidebar voi dung
          breakdown nay (2026-10-06, yeu cau nguoi dung) - the o day chi con hien khi THAT SU can
          hanh dong (con no phai nap - "co de xuat dang cho duyet" khong con la ly do rieng tu
          2026-10-14, vi banner "Bước tiếp theo" da bao roi, xem hidePendingBatch ben duoi), tranh
          lap lai "Can nap them: 0 d" vo nghia tren moi lan tai trang. Phia Tasker
          (TaskerJobDetailPage.tsx) khong co the sidebar tuong duong nen giu nguyen hanh vi cu:
          luon hien khi co summary. */}
      {winningApplicationId && extraCostSummary
        && (!isPoster || extraCostSummary.deltaNeeded > 0) && (
        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ fontSize: 'var(--fs-h3)' }}>Chi phí phát sinh</h2>
          <ExtraCostBreakdownCard
            summary={extraCostSummary}
            viewerRole={role}
            hideBreakdown={isPoster}
            // Poster da thay banner "Bước tiếp theo" rieng cho de xuat dang cho duyet (xem stage
            // 'working' o tren) - an phan "CHI PHÍ PHÁT SINH · CHỜ DUYỆT" o day de khong trung lap
            // (nguoi dung bao cao 2026-10-14). Tasker khong co banner tuong duong nen van giu.
            hidePendingBatch={isPoster}
            topUpBusy={extraCostActionBusyId === 'top-up'}
            actionBusyBatchId={extraCostActionBusyId}
            onOpenConfirmPrice={!isPoster ? (batchId) => setConfirmPriceBatchId(batchId) : undefined}
            onOpenWithdrawReason={!isPoster ? (batchId) => setWithdrawReasonBatchId(batchId) : undefined}
            onViewPendingInChat={() => navigate(chatHref)}
            onTopUp={() => {
              setExtraCostActionBusyId('top-up')
              topUpExtraCostEscrow(winningApplicationId)
                // topUpExtraCostEscrow() tao phien PayOS PENDING cho dung phan chenh lech - dieu
                // huong sang ThanhToanTamGiuPage (cung man voi luc tao booking lan dau, chi doi
                // copy qua ?topup=1) de Poster thanh toan that, thay vi chi cap nhat summary tai
                // cho roi khong co cach nao mo checkoutUrl (truoc day bo qua field nay hoan toan).
                .then(() => navigate(`/viec-cua-toi/${taskId}/thanh-toan/${winningApplicationId}?topup=1`))
                .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Nạp thêm thất bại, thử lại sau.'))
                .finally(() => setExtraCostActionBusyId(null))
            }}
            onApprove={(batchId) => runExtraCostAction(batchId, approveExtraCostBatch(winningApplicationId, batchId), 'Thao tác thất bại, thử lại sau.')}
            onReject={(batchId) => runExtraCostAction(batchId, rejectExtraCostBatch(winningApplicationId, batchId), 'Thao tác thất bại, thử lại sau.')}
            onWithdraw={(batchId) => runExtraCostAction(batchId, withdrawExtraCostBatch(winningApplicationId, batchId), 'Thu hồi thất bại, thử lại sau.')}
          />
        </Card>
      )}

      {/* Khoa form danh gia cho toi khi payout THAT settled=true (2026-11-10, bao cao nguoi dung) -
          tranh buoc "Thanh toan" va "Danh gia" tick cung luc o header, xem Javadoc
          BookingFacade.isSettlementComplete()/ReviewFacadeImpl.submit() (BE da nem
          SETTLEMENT_NOT_COMPLETE neu lach qua gate nay). */}
      {stage === 'payout' && !rated && !settled && (
        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3">
            <Icon name="clock" size={22} />
            <span className="tc-label">Chờ thanh toán hoàn tất</span>
          </div>
          <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
            Bạn sẽ đánh giá được {otherName} ngay sau khi khoản thanh toán cho công việc này được xác nhận hoàn tất.
          </p>
        </Card>
      )}

      {stage === 'payout' && !rated && settled && (
        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
          <div className="flex items-center gap-3">
            <Avatar name={otherName} size={44} />
            <div className="flex-1" style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>Đánh giá {otherName}</h2>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex" style={{ gap: 2 }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i} sao`}
                  onClick={() => setScore(i)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: i <= score ? 'var(--amber-400)' : 'var(--border-strong)' }}
                >
                  <Icon name="star" filled={i <= score} size={26} />
                </button>
              ))}
            </div>
            {score > 0 && <span style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-semibold)' }}>{score}/5</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {RATE_TAGS[role].map((tag) => (
              <Chip key={tag} selected={tags.includes(tag)} onClick={() => toggleTag(tag)}>{tag}</Chip>
            ))}
          </div>
          <Field label="Nhận xét">
            <Textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={isPoster ? 'Tasker đến có đúng giờ không, làm có cẩn thận không' : 'Người đăng mô tả việc có đúng không, nghiệm thu có nhanh không'}
            />
          </Field>
          {lowScore && (
            <Alert tone="warning" title="Đánh giá dưới 3 sao cần nêu lý do">
              Hãy viết điều chưa ổn để {otherFirst} hiểu và cải thiện. Đánh giá không thay đổi số tiền đã giải ngân.
            </Alert>
          )}
          <div className="flex gap-3 flex-wrap items-center">
            <Button icon="send" disabled={cantRate || reviewSubmitting} onClick={handleSubmitReview}>Gửi đánh giá</Button>
          </div>
        </Card>
      )}

      {rated && reviewPair?.mine && (
        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3" style={{ color: 'var(--teal-600)' }}>
            <Icon name="check-check" size={22} />
            <h2 style={{ fontSize: 'var(--fs-h3)', color: 'var(--text-title)' }}>Bạn đã gửi đánh giá {reviewPair.mine.score}/5</h2>
          </div>
          {!reviewPair.theirs ? (
            <>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                {otherName} chưa đánh giá bạn. Đánh giá của bạn được giữ kín đến khi họ gửi — khi đó cả hai hiện
                cùng lúc và không sửa được.
              </p>
              <ReviewRow name="Bạn" role={isPoster ? 'đánh giá tasker' : 'đánh giá người đăng việc'} score={reviewPair.mine.score} date="vừa xong" tags={reviewPair.mine.tags}>
                {reviewPair.mine.comment || 'Không có nhận xét.'}
              </ReviewRow>
            </>
          ) : (
            <>
              <span className="tc-label">Đánh giá hai chiều · đã công khai</span>
              <ReviewRow name={otherName} role={isPoster ? 'đánh giá người đăng việc' : 'đánh giá tasker'} score={reviewPair.theirs.score} date="vừa xong" tags={reviewPair.theirs.tags}>
                {reviewPair.theirs.comment || 'Không có nhận xét.'}
              </ReviewRow>
              <ReviewRow name="Bạn" role={isPoster ? 'đánh giá tasker' : 'đánh giá người đăng việc'} score={reviewPair.mine.score} date="vừa xong" tags={reviewPair.mine.tags}>
                {reviewPair.mine.comment || 'Không có nhận xét.'}
              </ReviewRow>
            </>
          )}
        </Card>
      )}

      {showDirections && (
        <DirectionsModal
          destination={{ lat, lng, addressText }}
          onClose={() => setShowDirections(false)}
          onStartMoving={!isPoster && travelStatus === 'CONFIRMED' ? handleStartMoving : undefined}
          startMovingBusy={travelBusy}
        />
      )}

      {rescheduleDialogOpen && (
        <RescheduleProposalDialog
          busy={rescheduleSubmitting}
          onClose={() => setRescheduleDialogOpen(false)}
          onSubmit={handleCreateRescheduleProposal}
        />
      )}

      {cancelBookingDialogOpen && winningApplicationId && (
        <CancelBookingDialog
          applicationId={winningApplicationId}
          isCash={isCash}
          onClose={() => setCancelBookingDialogOpen(false)}
          onCancelled={() => onRefresh?.()}
        />
      )}

      {extraCostDialogOpen && winningApplicationId && (
        <ExtraCostDialog
          applicationId={winningApplicationId}
          busy={extraCostSubmitting}
          onClose={() => setExtraCostDialogOpen(false)}
          onSubmit={handleSubmitExtraCost}
        />
      )}

      {confirmPriceBatch && winningApplicationId && (
        <ConfirmExtraCostPriceDialog
          applicationId={winningApplicationId}
          batch={confirmPriceBatch}
          busy={confirmPriceBusy}
          onClose={() => setConfirmPriceBatchId(null)}
          onSubmit={handleSubmitConfirmPrice}
        />
      )}

      {withdrawReasonBatch && (
        <WithdrawExtraCostReasonDialog
          batch={withdrawReasonBatch}
          busy={withdrawReasonBusy}
          onClose={() => setWithdrawReasonBatchId(null)}
          onSubmit={handleSubmitWithdrawReason}
        />
      )}
    </div>
  )
}

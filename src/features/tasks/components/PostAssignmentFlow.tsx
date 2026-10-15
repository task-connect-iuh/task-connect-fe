import { useEffect, useState } from 'react'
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
import {
  approveExtraCostBatch,
  confirmApplicationCompletion,
  getExtraCostSummary,
  getPlatformFeeObligation,
  markBookingArrived,
  rejectExtraCostBatch,
  reportApplicationDone,
  requestPlatformFeeObligationCheckoutLink,
  startBookingMoving,
  startBookingWorking,
  topUpExtraCostEscrow,
  withdrawExtraCostBatch,
} from '../../../api/tasks.ts'
import type { BookingStatus, ExtraCostMoneySummaryResponse, PlatformFeeObligationSummary } from '../../../api/tasks.ts'
import { getSystemParameters } from '../../../api/systemParameters.ts'
import { ApiError } from '../../../api/client.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { formatVnd } from '../../chat/chatFormat.ts'
import { useGeolocationReporter } from '../../booking/useGeolocationReporter.ts'
import { useBookingStatusSocket } from '../../booking/useBookingStatusSocket.ts'
import { useReviewsSocket } from '../../booking/useReviewsSocket.ts'
import { getReviews, submitReview } from '../../../api/reviews.ts'
import type { ReviewPairResponse } from '../../../api/reviews.ts'
import { ExtraCostBreakdownCard } from './ExtraCostBreakdownCard.tsx'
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
  // (lifecycleStepFor(ASSIGNED)) suot ca luc stage mo phong o day da sang
  // "working"/"payout"/"rated".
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
const STAGE_STEP: Record<Stage, number> = { booked: 3, working: 3, review: 3, payout: 4, rated: 5 }

const RATE_TAGS: Record<'POSTER' | 'TASKER', string[]> = {
  POSTER: ['Đúng giờ', 'Báo giá rõ trước khi làm', 'Làm việc cẩn thận', 'Dọn dẹp sạch sẽ'],
  TASKER: ['Mô tả việc đúng thực tế', 'Nghiệm thu nhanh', 'Thanh toán đúng hạn', 'Dễ trao đổi'],
}

function formatClockTime(iso: string | null) {
  if (!iso) return 'giờ đã hẹn'
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/**
 * Giao dien toan bo doan SAU KHI GIAO VIEC (task.status === ASSIGNED): dang di chuyen/lam ->
 * nghiem thu -> giai ngan -> danh gia hai chieu. Tu 2026-10-05 (quyet dinh nguoi dung, xem
 * docs/PROGRESS-BOOKING-MODULE.md) 2 buoc "Bao da xong"/"Xac nhan hoan tat" la hanh dong THAT.
 * Tu 2026-10-07 (3 dot lien tiep, cung quyet dinh nguoi dung): (1) "Bat dau di chuyen"/"Toi da
 * den noi"/"Bat dau lam" THAT (startBookingMoving()/markBookingArrived()/startBookingWorking())
 * - Poster thay vi tri Tasker live qua WebSocket (LiveTaskerMap.tsx) va nhan SYSTEM message qua
 * Chat cho moi moc, xem travelStatus/initialTravelStatusFor; (2) "Xac nhan hoan tat" giai ngan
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
  const [stage, setStage] = useState<Stage>(() => initialStageFor(bookingStatus))
  const [completing, setCompleting] = useState(false)

  useEffect(() => { onStageChange?.(STAGE_STEP[stage]) }, [stage, onStageChange])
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

  const handleStartMoving = () => {
    if (!winningApplicationId) return
    setTravelBusy(true)
    startBookingMoving(winningApplicationId)
      .then(() => setTravelStatus('MOVING'))
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Bắt đầu di chuyển thất bại, thử lại sau.'))
      .finally(() => setTravelBusy(false))
  }

  const handleMarkArrived = () => {
    if (!winningApplicationId) return
    setTravelBusy(true)
    markBookingArrived(winningApplicationId)
      .then(() => setTravelStatus('ARRIVED'))
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Báo đã đến nơi thất bại, thử lại sau.'))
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

  const runExtraCostAction = (batchId: string, action: Promise<ExtraCostMoneySummaryResponse>, failMessage: string) => {
    setExtraCostActionBusyId(batchId)
    action
      .then(setExtraCostSummary)
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : failMessage))
      .finally(() => setExtraCostActionBusyId(null))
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

  // feeBaseAmount/requiredTotal/approvedExtraTotal doc tu ExtraCostMoneySummaryResponse THAT khi
  // co (winningApplicationId ton tai). fee/net uu tien so THAT tu releaseResult (chinh session
  // nay vua goi confirmApplicationCompletion()) - fallback ve uoc luong client-side (cung cong
  // thuc lam tron xuong voi backend) khi chua co, vd ben khong hanh dong hoac sau khi tai lai
  // trang (2026-10-07, thay cho mo phong setTimeout cu).
  const feeBase = extraCostSummary?.feeBaseAmount ?? feeBaseAmount ?? 0
  const requiredTotal = extraCostSummary?.requiredTotal ?? (feeBase + (extraCostSummary?.approvedExtraTotal ?? 0))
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

  // Da tung gui danh gia tu truoc (vd tai lai trang) - chuyen thang sang stage 'rated' de header
  // LifecycleTracker dong bo dung buoc, khong doi nguoi dung bam lai.
  useEffect(() => {
    if (reviewPair?.mine) setStage('rated')
  }, [reviewPair])

  const handleSubmitReview = () => {
    if (!winningApplicationId) return
    const comment = [tags.join(', '), text.trim()].filter(Boolean).join('. ') || undefined
    setReviewSubmitting(true)
    submitReview(winningApplicationId, score, comment)
      .then(() => getReviews(winningApplicationId).then(setReviewPair))
      .then(() => setStage('rated'))
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi đánh giá thất bại, thử lại sau.'))
      .finally(() => setReviewSubmitting(false))
  }

  return (
    <div className="flex flex-col gap-5">
      {stage === 'booked' && (
        <Card tone="brand" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3">
            <Icon name={isPoster ? 'calendar-clock' : 'map-pin'} size={22} />
            <span className="tc-label">Bước tiếp theo</span>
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
                  ? `Việc này trả tiền mặt trực tiếp ${formatVnd(feeBase)} cho tasker, hệ thống không giữ khoản này. Bạn chưa phải làm gì thêm cho đến khi tasker bắt đầu di chuyển — nếu cần đổi giờ, hãy nhắn tasker trước.`
                  : `Tiền ${formatVnd(feeBase)} đã được tạm giữ. Bạn chưa phải làm gì thêm cho đến khi tasker bắt đầu di chuyển — nếu cần đổi giờ, hãy nhắn tasker trước.`)}
                {travelStatus === 'MOVING' && 'Vị trí cập nhật trực tiếp trên bản đồ bên dưới.'}
                {travelStatus === 'ARRIVED' && 'Tasker đang kiểm tra tình trạng trước khi bắt đầu làm.'}
              </p>
              {travelStatus === 'MOVING' && winningApplicationId && (
                <LiveTaskerMap applicationId={winningApplicationId} destination={{ lat, lng }} />
              )}
              <div className="flex gap-3 flex-wrap items-center">
                <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>Nhắn {otherName}</Button>
              </div>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>
                {travelStatus === 'CONFIRMED' && `Đến ${addressText} lúc ${formatClockTime(scheduledAt)}`}
                {travelStatus === 'MOVING' && 'Đang đến chỗ làm'}
                {travelStatus === 'ARRIVED' && 'Bạn đã đến nơi'}
              </h2>
              <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                {travelStatus === 'CONFIRMED' && `Bạn đã được chọn và người đăng đã tạm giữ ${formatVnd(feeBase)}. Khi xuất phát, bấm "Bắt đầu di chuyển".`}
                {travelStatus === 'MOVING' && 'Khi đến nơi, bấm "Tôi đã đến nơi" để báo cho người đăng.'}
                {travelStatus === 'ARRIVED' && 'Kiểm tra tình trạng trước, rồi bấm "Bắt đầu làm". Thời gian làm việc tính từ lúc này.'}
              </p>
              <div className="flex gap-3 flex-wrap items-center">
                {travelStatus === 'CONFIRMED' && <Button icon="footprints" disabled={travelBusy} onClick={handleStartMoving}>Bắt đầu di chuyển</Button>}
                {travelStatus === 'MOVING' && <Button icon="map-pin-check" disabled={travelBusy} onClick={handleMarkArrived}>Tôi đã đến nơi</Button>}
                {travelStatus === 'ARRIVED' && <Button icon="play" disabled={travelBusy} onClick={handleStartWorking}>Bắt đầu làm</Button>}
                <Button variant="secondary" icon="navigation" onClick={() => setShowDirections(true)}>Chỉ đường</Button>
                <Button variant="ghost" icon="message-square" onClick={() => navigate(chatHref)}>Nhắn người đăng</Button>
              </div>
            </>
          )}
        </Card>
      )}

      {stage === 'working' && (
        <Card tone="brand" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center gap-3">
            <Icon name="hard-hat" size={22} />
            <span className="tc-label">Bước tiếp theo</span>
          </div>
          <h2 style={{ fontSize: 'var(--fs-h3)' }}>{isPoster ? `${otherName} đang làm` : 'Đang làm'}</h2>
          <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
            {isPoster
              ? 'Nếu tasker gửi chi phí phát sinh, khoản đó hiện ở phần dưới — chỉ cộng vào tổng khi bạn đồng ý.'
              : 'Nếu cần thêm vật tư hoặc công ngoài thoả thuận, gửi chi phí phát sinh qua Tin nhắn trước khi tính. Khi xong, bấm "Báo đã xong".'}
          </p>
          <div className="flex gap-3 flex-wrap items-center">
            <Button variant="secondary" icon="message-square" onClick={() => navigate(chatHref)}>
              {isPoster ? `Nhắn ${otherName}` : 'Nhắn người đăng'}
            </Button>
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
            <span className="tc-label">Bước tiếp theo</span>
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
            <StatusPill status="RELEASED" />
          </div>
          <h2 style={{ fontSize: 'var(--fs-h3)' }}>
            {isPoster ? `Đã giải ngân cho ${otherName}` : `${net != null ? formatVnd(net) : ''} đang chuyển về ngân hàng của bạn`}
          </h2>
          <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
            {isPoster
              ? `Bạn đã trả đủ ${formatVnd(requiredTotal)}. Việc đã xong về mặt thanh toán.`
              : 'Tiền công tự chuyển ngay về tài khoản ngân hàng đã liên kết, không cần bấm rút - xem chi tiết ở Thu nhập của tôi.'}
          </p>
          {!isPoster && (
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
          hanh dong (con no phai nap, hoac co de xuat phat sinh dang cho duyet), tranh lap lai
          "Can nap them: 0 d" vo nghia tren moi lan tai trang. Phia Tasker (TaskerJobDetailPage.tsx)
          khong co the sidebar tuong duong nen giu nguyen hanh vi cu: luon hien khi co summary. */}
      {winningApplicationId && extraCostSummary
        && (!isPoster || extraCostSummary.pendingBatch != null || extraCostSummary.deltaNeeded > 0) && (
        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ fontSize: 'var(--fs-h3)' }}>Chi phí phát sinh</h2>
          <ExtraCostBreakdownCard
            summary={extraCostSummary}
            viewerRole={role}
            hideBreakdown={isPoster}
            topUpBusy={extraCostActionBusyId === 'top-up'}
            actionBusyBatchId={extraCostActionBusyId}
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

      {stage === 'payout' && !rated && (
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
                  <Icon name="star" size={26} />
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
              <ReviewRow name="Bạn" role={isPoster ? 'đánh giá tasker' : 'đánh giá người đăng việc'} score={reviewPair.mine.score} date="vừa xong">
                {reviewPair.mine.comment || 'Không có nhận xét.'}
              </ReviewRow>
            </>
          ) : (
            <>
              <span className="tc-label">Đánh giá hai chiều · đã công khai</span>
              <ReviewRow name={otherName} role={isPoster ? 'đánh giá người đăng việc' : 'đánh giá tasker'} score={reviewPair.theirs.score} date="vừa xong">
                {reviewPair.theirs.comment || 'Không có nhận xét.'}
              </ReviewRow>
              <ReviewRow name="Bạn" role={isPoster ? 'đánh giá tasker' : 'đánh giá người đăng việc'} score={reviewPair.mine.score} date="vừa xong">
                {reviewPair.mine.comment || 'Không có nhận xét.'}
              </ReviewRow>
            </>
          )}
        </Card>
      )}

      {showDirections && (
        <DirectionsModal destination={{ lat, lng, addressText }} onClose={() => setShowDirections(false)} />
      )}
    </div>
  )
}

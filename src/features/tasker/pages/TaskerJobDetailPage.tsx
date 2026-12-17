import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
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
import { KycStatus } from '@ds/components/marketplace/KycStatus'
import { PosterAvatarButton, PosterProfileDialog } from '../../../features/profile/PosterProfileDialog.tsx'
import { JobLifecycleTracker } from '../../../features/tasks/components/JobLifecycleTracker.tsx'
import { isTaskOverdue } from '../../../features/tasks/taskTiming.ts'
import { UrgentBadge } from '../../../features/tasks/UrgentBadge.tsx'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { Radio } from '@ds/components/forms/Radio'
import { Textarea } from '@ds/components/forms/Textarea'
import { AppShell } from '../../../components/AppShell.tsx'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { ImageLightbox } from '../../booking/components/ImageLightbox.tsx'
import { listCertificateRequirements, getMyCertifications, getPublicProfile } from '../../../api/users.ts'
import type { CategoryCertificateRequirementResponse, CertificationDetailResponse, PublicProfileResponse } from '../../../api/users.ts'
import { getApplicationChatStatus } from '../../../api/chat.ts'
import { BANK_MISSING_HINT, useBankLinked } from '../../../features/tasker/useBankLinked.ts'
import { BankLinkNotice } from '../../../features/tasker/BankLinkNotice.tsx'
import { useScheduleConflictGuard } from '../../../features/tasker/useScheduleConflictGuard.tsx'
import {
  acceptInvite, applyFromInquiry, applyToTask, createInquiry, declineInvite, getFeedTask, getMyApplications,
  reconfirmApplication, withdrawApplication,
} from '../../../api/tasks.ts'
import type { MyApplicationResponse, TaskFeedItemResponse } from '../../../api/tasks.ts'
import type { NotificationType } from '../../../api/notifications.ts'
import { ApiError } from '../../../api/client.ts'
import { toKycStatusState, useTaskerEligibility } from '../../../features/tasker/useTaskerEligibility.ts'
import { formatChatTime } from '../../../features/chat/chatFormat.ts'
import { PriceNegotiationPanel } from '../../../features/chat/components/PriceNegotiationPanel.tsx'
import { PostAssignmentFlow } from '../../../features/tasks/components/PostAssignmentFlow.tsx'
import type { PostAssignmentMoney } from '../../../features/tasks/components/PostAssignmentFlow.tsx'
import { LOCATION_TYPE_LABELS } from '../../../utils/locationType.ts'
import { SUPPLIES_STATUS_LABELS } from '../../../utils/suppliesStatus.ts'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, BUDGET_RANGE_MESSAGE, formatThousandVnd } from '../../../utils/taskForm.ts'
import { useImageLightbox } from '../../../utils/useImageLightbox.ts'
import { useNotificationStore } from '../../../stores/useNotificationStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import {
  applicationLifecycleStep, applicationMatchingHint, applicationStatusBadge, CATEGORY_ICON_BY_NAME, formatBudget,
  formatDateTime, formatDistance, isApplicationDimmed,
} from './TaskerJobsPage.tsx'

// Ty le phi nen tang DA CHOT (8%, xem 02-source-of-truth.md) - CHI de xem truoc so tien o rail
// ben phai, cung cach dung nhu PostTaskPage.tsx. Khong phai tinh toan escrow that.
const PLATFORM_FEE_RATE = 0.08

// 2 nut o dau trang ("Nhan nguoi dang", "Xem chi tiet") - size md (khong con sm) + chieu rong toi thieu
// de to hon, dong deu nhau va cung kich thuoc voi nut trong PostAssignmentFlow (yeu cau nguoi dung 2026-11-07).
// Da thu thu nho ve sm roi nguoi dung chon lai ban md nay.

/**
 * Cau mo ta vi sao don dang cho Tasker xac nhan (2026-11-06, gop xac nhan gio va gia thanh 1 nut "Van nhan
 * viec"): Poster doi gio, tu choi de xuat gia, hoac ca hai. Dung cho nextStepCopy() va the "Can ban xac nhan".
 */
function reconfirmReasonSentence(application: MyApplicationResponse): string {
  // previousScheduledAt null khi timeChangePending = gio cu la "thoa thuan", Poster vua chot gio lan dau.
  const timeVerb = application.previousScheduledAt ? 'đổi thời gian mong muốn' : 'chốt thời gian làm việc'
  if (application.timeChangePending && application.priceRejectionPending) {
    return `Người đăng vừa ${timeVerb} và từ chối đề xuất giá của bạn.`
  }
  if (application.priceRejectionPending) return 'Người đăng vừa từ chối đề xuất giá của bạn.'
  return `Người đăng vừa ${timeVerb}.`
}

function formatVnd(amount: number) {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`
}

function formatScheduleLabel(iso: string | null) {
  if (!iso) return 'Thời gian thoả thuận'
  const date = new Date(iso)
  const weekday = date.toLocaleDateString('vi-VN', { weekday: 'long' })
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${time}`
}

interface RequirementRow {
  requirement: CategoryCertificateRequirementResponse
  approved: boolean
}

interface AppliedJobViewProps {
  application: MyApplicationResponse
  onRefresh: () => void
}

interface NextStepCopy {
  title: string
  body: string
  // Dong DA XONG dau mini-timeline (moc createdAt) - INQUIRING la "bat dau hoi them", khong phai
  // "gui ung tuyen" (truoc 2026-11-04 luon ghi "Bạn gửi ứng tuyển", sai voi don chi dang hoi them,
  // nguoi dung bao loi). Khop applicationStatus.ts ben mobile.
  // Tuy chon - loi moi (INVITED) chi co 1 moc "dang cho", khong co moc "bat dau" vi Tasker khong
  // phai nguoi khoi xuong (Poster moi, khong phai Tasker ung tuyen).
  startLabel?: string
  startIcon?: string
  // Nhan + icon cho buoc "dang cho" o cuoi mini-timeline cua the "Buoc tiep theo" (theo mau
  // tham khao nguoi dung gui 2026-10-06) - KHONG kem moc thoi gian/han (vd "Han 12:00" trong
  // mau) vi API chua co du lieu do, nguoi dung dong y bo qua phan nay.
  pendingLabel: string
  pendingIcon: string
}

/**
 * Noi dung the "Buoc tiep theo" cua AppliedJobView (them 2026-10-06, theo mau tham khao chi
 * tiet cong viec cua Poster) - CHI dung cac truong THAT da co tren MyApplicationResponse
 * (status/posterName), khong bia them moc "nguoi dang da xem luc..."/"han chon luc..." vi API
 * chua tra ve may gia tri do.
 */
function nextStepCopy(application: MyApplicationResponse): NextStepCopy {
  if (application.status === 'INQUIRING') {
    return {
      title: 'Đang hỏi thêm trước khi ứng tuyển',
      body: 'Trao đổi với người đăng qua tin nhắn trước. Khi sẵn sàng nhận việc, bấm "Ứng tuyển" để chính thức gửi hồ sơ.',
      startLabel: 'Bạn bắt đầu hỏi thêm',
      startIcon: 'message-circle',
      pendingLabel: 'Bạn gửi ứng tuyển chính thức',
      pendingIcon: 'send',
    }
  }
  // Loi moi truc tiep cua Poster dang cho chinh Tasker tra loi (them 2026-11-16) - noi ro "nhan
  // loi moi" KHONG phai "co viec ngay": don chi chuyen sang PENDING, Poster van phai bam "Chon
  // nguoi nay" + chon phuong thuc thanh toan (chot 2026-11-16).
  if (application.status === 'INVITED') {
    return {
      title: `${application.posterName ?? 'Người đăng'} mời bạn nhận việc này`,
      body: 'Bấm "Nhận lời mời" nếu bạn muốn làm việc này — bạn sẽ thành ứng viên và người đăng xác nhận chọn bạn ở bước sau. Không trả lời trước hạn thì lời mời tự hết hạn.',
      pendingLabel: 'Bạn trả lời lời mời',
      pendingIcon: 'mail',
    }
  }
  if (application.status === 'NEEDS_RECONFIRM') {
    return {
      title: 'Ứng tuyển trước đó không còn hiệu lực',
      body: 'Bấm "Ứng tuyển lại" nếu bạn vẫn muốn nhận việc này — hồ sơ cũ không tự động được xét lại.',
      startLabel: 'Bạn gửi ứng tuyển',
      startIcon: 'send',
      pendingLabel: 'Bạn ứng tuyển lại',
      pendingIcon: 'refresh-cw',
    }
  }
  if (application.status === 'TIME_CHANGED_NEEDS_RECONFIRM') {
    return {
      title: 'Cần bạn xác nhận lại thay đổi',
      body: `${reconfirmReasonSentence(application)} Bấm "Vẫn nhận việc" nếu bạn vẫn nhận việc này, hoặc "Rút ứng tuyển" nếu không còn phù hợp.`,
      startLabel: 'Bạn gửi ứng tuyển',
      startIcon: 'send',
      pendingLabel: 'Bạn xác nhận lại thay đổi',
      pendingIcon: 'calendar-clock',
    }
  }
  return {
    title: `Chờ ${application.posterName ?? 'người đăng'} chọn người làm`,
    body: 'Người đăng sẽ xem hồ sơ ứng tuyển và chọn người phù hợp. Nếu được chọn, bạn nhận thông báo ngay và tiền công được lưu trên hệ thống trước khi bạn cần tới làm. Nếu không được chọn, ứng tuyển tự đóng và bạn không mất gì.',
    startLabel: 'Bạn gửi ứng tuyển',
    startIcon: 'send',
    pendingLabel: `${application.posterName ?? 'Người đăng'} chọn người làm`,
    pendingIcon: 'user',
  }
}

interface EndedCopy {
  // Icon dung chung cho ca badge dau the lan dong ket thuc trong mini-timeline (cung 1 ly do nen
  // cung 1 icon, tranh nguoi doc phai doi chieu 2 icon khac nhau cho 1 su kien).
  icon: string
  title: string
  body: string
  // Nhan + moc thoi gian cua dong "ket thuc" trong mini-timeline - at=null khi khong co du lieu
  // THAT tuong ung (vd taskReviewedAt chua tung duoc ghi) de FE an han dong nay thay vi bia gio.
  endLabel: string
  endAt: string | null
  // Ly do THAT (rejectionReason/cancelReason, cung du lieu voi TaskResponse ben Poster) neu BE co
  // tra ve - hien them 1 Alert rieng khi khac null, khong bia noi dung.
  reason: string | null
}

/**
 * Noi dung the "Ung tuyen da dong" cua AppliedJobView khi don da ket thuc khong con hoat dong
 * (isApplicationDimmed() = true, xem TaskerJobsPage.tsx) - thay the hoan toan the "Buoc tiep
 * theo" (nextStepCopy chi danh cho don CON hoat dong). Uu tien theo thu tu: REJECTED/
 * REJECTED_AUTO/WITHDRAWN (hanh dong gan voi DUNG don ung tuyen nay) truoc taskStatus=REJECTED/
 * CANCELLED (su kien xay ra cho CA cong viec, anh huong moi don) - cung thu tu voi cach
 * TaskerJobsPage.tsx xep 1 don vua REJECTED vua thuoc task CANCELLED vao chip "Khong duoc chon"
 * thay vi "Viec bi huy" (yeu cau nguoi dung 2026-10-06, xem matchesEndedReason). Moc thoi gian
 * dung dung du lieu THAT: respondedAt cho 3 hanh dong rieng cua don (BE ghi luc
 * reject()/rejectAuto()/withdraw()), taskReviewedAt cho truong hop Admin tu choi CA cong viec
 * (respondedAt cua don khong doi trong truong hop nay vi status cua don khong lien quan, xem
 * Javadoc MyApplicationResponse.java ben BE) - KHONG bia moc "nguoi dang da xem ung tuyen" vi BE
 * chua co du lieu nay cho Tasker (yeu cau nguoi dung 2026-10-13, chap nhan bo dong nay).
 */
function endedCopy(application: MyApplicationResponse): EndedCopy {
  const poster = application.posterName ?? 'Người đăng'
  if (application.status === 'REJECTED') {
    return {
      icon: 'x-circle',
      title: `${poster} đã từ chối ứng tuyển của bạn`,
      body: 'Người đăng đã xem và quyết định không chọn ứng tuyển của bạn cho việc này. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Người đăng từ chối đơn',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  if (application.status === 'REJECTED_AUTO') {
    // Don do POSTER tao (loi moi) cung roi vao REJECTED_AUTO qua cascade finalizeAssignment()
    // ben BE khi Poster chot mot nguoi khac - ke ca khi Tasker CHUA kip tra loi loi moi. Luc do
    // noi "ung tuyen cua ban tu dong" la sai: Tasker chua gui ung tuyen nao (them 2026-11-16).
    const invited = application.initiatedBy === 'POSTER'
    return {
      icon: 'users',
      title: 'Người đăng đã chọn người khác',
      body: invited
        ? `${poster} đã xác nhận một người khác cho việc này nên lời mời dành cho bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.`
        : 'Người đăng đã xác nhận một ứng viên khác cho việc này nên ứng tuyển của bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Người đăng chọn người khác',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  if (application.status === 'WITHDRAWN') {
    return {
      icon: 'undo-2',
      title: 'Bạn đã rút ứng tuyển',
      body: 'Bạn đã chủ động rút ứng tuyển cho việc này trước khi được chọn. Việc này không ảnh hưởng điểm uy tín của bạn.',
      endLabel: 'Bạn rút ứng tuyển',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  // 3 cach 1 loi moi truc tiep dong lai ma khong thanh ung vien (them 2026-11-16) - tach rieng
  // vi 3 ly do nay khac han "bi tu choi don ung tuyen": Tasker chu dong tu choi, qua han phan
  // hoi, hoac Poster thu hoi. respondedAt la moc BE ghi cho ca 3 (decline/expire/revoke).
  if (application.status === 'DECLINED') {
    return {
      icon: 'mail-x',
      title: 'Bạn đã từ chối lời mời này',
      body: `Bạn đã từ chối lời mời của ${poster} cho việc này. ${poster} không mời lại bạn cho đúng việc này được nữa.`,
      endLabel: 'Bạn từ chối lời mời',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  if (application.status === 'INVITE_EXPIRED') {
    return {
      icon: 'mail-x',
      title: 'Lời mời đã hết hạn',
      body: `Lời mời của ${poster} hết hạn trước khi bạn trả lời. Việc này không ảnh hưởng điểm uy tín của bạn - nếu việc vẫn đang mở, bạn có thể tự ứng tuyển.`,
      endLabel: 'Lời mời hết hạn',
      endAt: application.expiresAt ?? application.respondedAt,
      reason: null,
    }
  }
  if (application.status === 'INVITE_REVOKED') {
    return {
      icon: 'undo-2',
      title: `${poster} đã thu hồi lời mời`,
      body: `${poster} thu hồi lời mời trước khi bạn trả lời. Nếu việc vẫn đang mở, bạn có thể tự ứng tuyển như bình thường.`,
      endLabel: 'Người đăng thu hồi lời mời',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  if (application.taskStatus === 'REJECTED') {
    return {
      icon: 'shield-x',
      title: 'Việc này bị quản trị viên từ chối',
      body: 'Quản trị viên đã từ chối công việc sau khi kiểm duyệt nên ứng tuyển của bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Quản trị viên từ chối việc',
      endAt: application.taskReviewedAt,
      reason: application.taskRejectionReason,
    }
  }
  // Viec tu het han (2026-11-13, TaskExpiryService): don "song" bi BE chuyen CANCELLED nhung KHONG phai do Poster
  // huy - phai xet truoc nhanh cuoi (neu khong se ghi sai "Poster da huy viec"). Khong co moc thoi gian that cua luc
  // het han tren MyApplicationResponse nen endAt = null (FE an dong nay, khong bia gio).
  if (application.taskStatus === 'EXPIRED') {
    return {
      icon: 'clock',
      title: 'Việc đã hết hạn',
      body: 'Việc đã quá giờ hẹn mà người đăng chưa chọn người làm nên đã tự đóng. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Việc hết hạn',
      endAt: null,
      reason: null,
    }
  }
  // Rieng truong hop booking cua CHINH don nay bi huy SAU KHI da duoc chon (cancellationReason
  // khac null, V152, 2026-12-17) - phai xet TRUOC nhanh chung chung ben duoi (neu khong se noi sai
  // "Nguoi dang huy khi chua chon ai" trong khi don nay CHINH la don da duoc chon).
  if (application.cancellationReason === 'TASKER_NO_SHOW') {
    return {
      icon: 'trash-2',
      title: `${poster} đã huỷ lịch hẹn vì bạn không đến`,
      body: 'Đã quá giờ hẹn mà bạn chưa đến nơi nên người đăng đã huỷ lịch hẹn này. Bạn đã bị ghi nhận vi phạm, có thể ảnh hưởng đến việc nhận việc sau này.',
      endLabel: 'Người đăng huỷ vì bạn không đến',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  if (application.cancellationReason === 'TASKER_CANCELLED_MID_JOB') {
    return {
      icon: 'trash-2',
      title: 'Bạn đã tự huỷ việc này',
      body: 'Bạn đã tự huỷ việc này khi đang thực hiện. Bạn đã bị ghi nhận vi phạm, có thể ảnh hưởng đến việc nhận việc sau này.',
      endLabel: 'Bạn tự huỷ việc',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  if (application.cancellationReason === 'POSTER_CANCELLED') {
    return {
      icon: 'trash-2',
      title: `${poster} đã huỷ lịch hẹn này`,
      body: 'Người đăng đã huỷ lịch hẹn này trước giờ hẹn. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Người đăng huỷ lịch hẹn',
      endAt: application.respondedAt,
      reason: null,
    }
  }
  // Con lai: status === 'CANCELLED' hoac taskStatus === 'CANCELLED' MA don nay CHUA TUNG duoc chon
  // (cancellationReason null - Poster huy ca cong viec khi chua chon ai).
  return {
    icon: 'trash-2',
    title: `${poster} đã huỷ việc này`,
    body: 'Người đăng huỷ khi chưa chọn ai, nên ứng tuyển của bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.',
    endLabel: 'Người đăng huỷ việc',
    endAt: application.respondedAt,
    reason: application.taskCancelReason,
  }
}

/**
 * Nhanh "da ung tuyen/da nhan" cua trang chi tiet (them 2026-10-05) - render khi Tasker da co
 * don ung tuyen cho task nay (tim qua getMyApplications(), xem TaskerJobDetailPage ben duoi),
 * thay the hoan toan ApplicationDetailDialog cu (TaskerJobsPage.tsx, van giu nguyen vi
 * InboxPage.tsx con dung). application.hasBooking la tin hieu dung duy nhat cho "da duoc chon"
 * (UC11 giu nguyen status=PENDING, xem Javadoc TaskApplicationService.confirm() o BE) - khi
 * true, chuyen hoan toan sang PostAssignmentFlow (mo phong lam viec -> giai ngan -> danh gia);
 * khi false, hien thong tin + dai nut hanh dong y nguyen ApplicationRow cua TaskerJobsPage.tsx.
 */
function AppliedJobView({ application, onRefresh }: AppliedJobViewProps) {
  const navigate = useNavigate()
  const lightbox = useImageLightbox()
  const [busy, setBusy] = useState(false)
  const { guard: guardScheduleConflict, dialog: scheduleConflictDialog } = useScheduleConflictGuard()
  const badge = applicationStatusBadge(application)
  // Buoc mo phong hien tai cua PostAssignmentFlow khi hasBooking - dung de hien LifecycleTracker
  // dong bo voi noi dung ben duoi, cung co che voi TaskDetailPage.tsx (Poster). Gia tri khoi tao
  // khop STAGE_STEP.booked (2, "Dang thuc hien") - PostAssignmentFlow ghi de ngay qua
  // onStageChange khi mount nen gia tri nay chi la fallback truoc render dau.
  const [mockStep, setMockStep] = useState(2)
  // So tien cua the "Ban se nhan" o rail khi hasBooking - PostAssignmentFlow bao len qua
  // onMoneyChange, null truoc lan render dau. released: da sang buoc giai ngan (STAGE_STEP.payout = 5).
  const [bookedMoney, setBookedMoney] = useState<PostAssignmentMoney | null>(null)
  const released = mockStep >= 5
  // Xac nhan truoc khi rut ung tuyen (yeu cau nguoi dung 2026-10-06) - hanh dong huy khong dao
  // nguoc duoc (mat cho trong hang cho cua Poster), nen can 1 buoc xac nhan truoc khi goi API that.
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false)
  // Dialog "Xem chi tiet" (them 2026-10-06, theo mau tham khao chi tiet cong viec cua Poster) -
  // gom mo ta/anh/dia chi/... cua CONG VIEC vao 1 dialog rieng thay vi liet ke het ngay tren than
  // trang nhu truoc, de than trang danh cho thong tin ve DON cua Tasker (thuong luong gia, ung
  // tuyen cua ban, nguoi dang viec) - dong bo cach TaskDetailPage.tsx (Poster) dang lam.
  const [infoOpen, setInfoOpen] = useState(false)
  // "Gia ban de nghi" cua the "Ung tuyen cua ban" ben duoi - lay TU PriceNegotiationPanel qua
  // callback onAppliedPriceChange (yeu cau nguoi dung 2026-10-12: phai TRUNG voi "Gia ung tuyen
  // ban dau" cua khung thuong luong gia, khong tinh rieng mot lan nua o day de tranh lech nhau).
  // Khoi tao bang taskBudgetAmount lam fallback truoc khi PriceNegotiationPanel tai xong.
  const [appliedPriceAmount, setAppliedPriceAmount] = useState<number | null>(application.taskBudgetAmount)
  // Ho so cong khai cua nguoi dang viec - chi tai khi da co booking (the "Nguoi dang viec" sau khi
  // nhan viec hien so dien thoai, yeu cau nguoi dung 2026-10-29). MyApplicationResponse khong co id
  // nguoi dang nen lay counterpartAccountId qua trang thai chat cua don (khong doi backend, cung cach
  // AssignedPartyCard.tsx ben mobile). Khong tai duoc thi an dong so dien thoai, the van hien.
  const [posterProfile, setPosterProfile] = useState<PublicProfileResponse | null>(null)
  useEffect(() => {
    if (!application.hasBooking) return
    let cancelled = false
    getApplicationChatStatus(application.applicationId)
      .then((status) => getPublicProfile(status.counterpartAccountId))
      .then((profile) => { if (!cancelled) setPosterProfile(profile) })
      .catch(() => { if (!cancelled) setPosterProfile(null) })
    return () => { cancelled = true }
  }, [application.hasBooking, application.applicationId])
  // Vi tri tren LifecycleTracker khi CHUA co booking - dung applicationLifecycleStep (da export
  // tu TaskerJobsPage.tsx) de dong bo dung 1 cach tinh voi the "Viec cua toi"; mockStep chi dung
  // khi hasBooking (PostAssignmentFlow tu bao qua onStageChange).
  const step = application.hasBooking ? mockStep : applicationLifecycleStep(application)
  // Gia co so de tinh "Ban se nhan neu duoc chon" (sidebar) - gia DA THONG NHAT qua chat neu co,
  // khong thi fallback ve ngan sach ban dau nguoi dang ghi - cung logic/hang so PLATFORM_FEE_RATE
  // voi the ngan sach o form ung tuyen (ben duoi trong file nay). null nghia la "thoa thuan truc
  // tiep", khong bia so.
  const priceBase = application.agreedPriceAmount ?? application.taskBudgetAmount
  // Don da ket thuc khong con hoat dong (xem isApplicationDimmed, TaskerJobsPage.tsx) - the
  // "Ung tuyen da dong" (endedCopy) thay the hoan toan nextStep/PriceNegotiationPanel/"Ung tuyen
  // cua ban" ben duoi, vi don nay se KHONG BAO GIO duoc chon nua (yeu cau nguoi dung 2026-10-13).
  const isEnded = isApplicationDimmed(application)
  const ended = isEnded ? endedCopy(application) : null
  // Loi moi truc tiep cua Poster dang cho chinh Tasker tra loi (them 2026-11-16) - doi nhan the
  // "Ung tuyen cua ban" thanh "Loi moi cua nguoi dang" va bat 2 nut Nhan/Tu choi, vi don nay do
  // POSTER tao: Tasker chua gui gi ca nen moi chu "ban gui/loi nhan cho nguoi dang" deu nguoc.
  const isOpenInvite = application.status === 'INVITED' && application.taskStatus === 'OPEN' && !application.hasBooking
  const nextStep = nextStepCopy(application)
  // Ung tuyen tu don hoi them cung bi BE chan khi chua co tai khoan ngan hang VERIFIED (2026-11-01).
  const { bankMissing } = useBankLinked()
  // Dong meta duoi tieu de - dung dung formatScheduleLabel/applicationMatchingHint da dung o the
  // "Viec cua toi" (TaskerJobsPage.tsx) de 2 noi hien GIONG HET nhau (yeu cau nguoi dung 2026-10-06).
  const matchingHint = applicationMatchingHint(application)
  // Gia DANG AP DUNG cho the "Ung tuyen cua ban"/"Loi moi cua nguoi dang" ben duoi (bao cao
  // nguoi dung 2026-11-16): hai ben da chot mot muc qua thuong luong thi phai hien dung muc do,
  // khong phai gia ung tuyen/gia moi BAN DAU. Truoc do the nay chi doc appliedPriceAmount (gia
  // ban dau, do PriceNegotiationPanel bao len) nen sau khi chot 130.000 no van hien 100.000 -
  // lech han voi o "Gia da thong nhat" cua chinh khung thuong luong ngay phia tren. Gia ban dau
  // khong mat di: khi 2 so khac nhau, no xuong dong chu thich ben duoi (xem JSX).
  const effectivePriceAmount = application.agreedPriceAmount ?? appliedPriceAmount
  const priceSettled = application.agreedPriceAmount != null
  // So sanh gia dang ap dung voi ngan sach Poster ghi luc dang viec, cho the "Ung tuyen cua ban"
  // (yeu cau nguoi dung 2026-10-12: cot "So voi ngan sach" phai tuy bien theo tung truong hop,
  // khong hardcode "Dung ngan sach").
  const budgetComparisonLabel = (() => {
    if (effectivePriceAmount == null) return 'Thoả thuận'
    if (application.taskBudgetAmount == null) return 'Ngân sách thoả thuận'
    const diff = effectivePriceAmount - application.taskBudgetAmount
    if (diff === 0) return `Đúng ngân sách ${formatVnd(effectivePriceAmount)}`
    if (diff > 0) return `Cao hơn ngân sách ${formatVnd(diff)}`
    return `Thấp hơn ngân sách ${formatVnd(Math.abs(diff))}`
  })()

  const handleWithdraw = () => {
    setConfirmWithdrawOpen(false)
    setBusy(true)
    withdrawApplication(application.taskId, application.applicationId)
      .then(() => { useToastStore.getState().pushToast('success', 'Đã rút ứng tuyển.'); onRefresh() })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Rút ứng tuyển thất bại, thử lại sau.'))
      .finally(() => setBusy(false))
  }
  const handleApplyFromInquiry = () => {
    // Canh bao mem trung gio truoc khi chuyen don INQUIRING -> PENDING (xem useScheduleConflictGuard).
    guardScheduleConflict(application.taskId, () => {
      setBusy(true)
      applyFromInquiry(application.taskId, application.applicationId)
        .then(() => { useToastStore.getState().pushToast('success', 'Đã gửi ứng tuyển.'); onRefresh() })
        .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi ứng tuyển thất bại, thử lại sau.'))
        .finally(() => setBusy(false))
    })
  }
  /**
   * Nhan loi moi truc tiep (INVITED -> PENDING) - KHONG tao Booking, Poster van phai bam "Chon
   * nguoi nay" + chon phuong thuc thanh toan (chot 2026-11-16). BE con chan them o day (chua xac
   * minh tai khoan ngan hang, dang no phi nen tang/hoan tien, dang bi xu ly ky luat) - cac loi do
   * hien nguyen van message tu ApiError.
   */
  const handleAcceptInvite = () => {
    setBusy(true)
    acceptInvite(application.taskId, application.applicationId)
      .then(() => { useToastStore.getState().pushToast('success', 'Đã nhận lời mời. Chờ người đăng xác nhận chọn bạn.'); onRefresh() })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Nhận lời mời thất bại, thử lại sau.'))
      .finally(() => setBusy(false))
  }
  /** Tu choi loi moi truc tiep (INVITED -> DECLINED) - Poster khong moi lai duoc cho dung viec nay. */
  const handleDeclineInvite = () => {
    setBusy(true)
    declineInvite(application.taskId, application.applicationId)
      .then(() => { useToastStore.getState().pushToast('success', 'Đã từ chối lời mời này.'); onRefresh() })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Từ chối lời mời thất bại, thử lại sau.'))
      .finally(() => setBusy(false))
  }
  const handleReconfirm = () => {
    // Canh bao mem neu gio MOI (sau khi Poster doi) trung voi viec da nhan (xem useScheduleConflictGuard).
    guardScheduleConflict(application.taskId, () => {
      setBusy(true)
      reconfirmApplication(application.taskId, application.applicationId)
        .then(() => { useToastStore.getState().pushToast('success', 'Đã xác nhận vẫn nhận công việc này.'); onRefresh() })
        .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Xác nhận thất bại, thử lại sau.'))
        .finally(() => setBusy(false))
    }, 'reconfirm')
  }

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

      {/* Viec da qua gio hen nhung Poster chua chon ai (dang trong an han, 2026-11-13): chi bao thong tin cho Tasker. */}
      {!isEnded && !application.hasBooking && isTaskOverdue({ status: application.taskStatus, scheduledAt: application.taskScheduledAt }) && (
        <Alert tone="warning" title="Công việc đã quá giờ hẹn">
          Người đăng chưa chọn người làm. Bạn sẽ được báo nếu họ đổi giờ hẹn hoặc việc được đóng.
        </Alert>
      )}

      <div className="flex flex-wrap items-start justify-between" style={{ gap: 'var(--sp-4)' }}>
        <div className="tc-head-title flex flex-col items-start gap-2" style={{ minWidth: 0 }}>
          <div className="flex items-center gap-2 flex-wrap">
            {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
            {application.taskStatus === 'REJECTED' && <Badge tone="danger">Việc bị admin từ chối</Badge>}
            {application.taskStatus === 'EXPIRED' && <Badge tone="neutral">Việc đã hết hạn</Badge>}
            {matchingHint && <Badge tone="neutral">{matchingHint}</Badge>}
            {application.taskUrgent && application.taskStatus === 'OPEN' && <UrgentBadge />}
          </div>
          {/* textWrap: 'wrap' - h1 mac dinh text-wrap: balance (design system) nen tieu de 2 dong bi
              co hep ~1/2 be rong, de trong 1 khoang lon truoc cum nut ben phai (2026-11-07). */}
          <h1 style={{ fontSize: 'var(--fs-h2)', textWrap: 'wrap' }}>{application.taskTitle}</h1>
        </div>
        <div className="flex flex-wrap gap-2 justify-end" style={{ flexShrink: 0 }}>
          {/* Luon hien, ke ben "Xem chi tiet" (2026-11-08, yeu cau nguoi dung - dao nguoc quyet dinh
              2026-10-15): nut nhan tin chi con 1 cho nay, KHONG lap lai o tung stage trong
              PostAssignmentFlow nua. */}
          <Button
            variant="secondary" icon="message-square"
            onClick={() => navigate(`/tin-nhan/${application.applicationId}`, { state: { counterpartName: application.posterName } })}
          >
            Nhắn người đăng
          </Button>
          <Button variant="secondary" icon="eye" onClick={() => setInfoOpen(true)}>Xem chi tiết</Button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        <span className="flex items-center gap-1">
          <Icon name={CATEGORY_ICON_BY_NAME[application.categoryName] ?? 'wrench'} size={15} />
          {application.categoryName}
        </span>
        <span>·</span>
        <span className="flex items-center gap-1">
          <Icon name="clock" size={15} />
          {formatScheduleLabel(application.taskScheduledAt)}
        </span>
        <span>·</span>
        <span className="flex items-center gap-1"><Icon name="user" size={15} />{application.posterName ?? 'Người đăng việc'}</span>
        {application.distanceKm != null && (
          <>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Icon name="map-pin" size={15} />
              Cách {formatDistance(application.distanceKm)}
            </span>
          </>
        )}
      </div>

      {step != null && (
        <div style={{ overflowX: 'auto' }}>
          <JobLifecycleTracker current={step} style={{ minWidth: 480 }} />
        </div>
      )}
    </div>
  )

  return (
    <AppShell navValue="jobs" title={application.taskTitle} headerContent={headerContent}>
      <div className="flex flex-col gap-5">
        <div className="tc-cols-rail" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
          <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
            {application.hasBooking ? (
              <>
                <PostAssignmentFlow
                  role="TASKER"
                  taskId={application.taskId}
                  otherName={application.posterName ?? 'Người đăng việc'}
                  scheduledAt={application.taskScheduledAt}
                  addressText={application.taskAddressText}
                  lat={application.taskLat}
                  lng={application.taskLng}
                  chatHref={`/tin-nhan/${application.applicationId}`}
                  winningApplicationId={application.applicationId}
                  feeBaseAmount={application.agreedPriceAmount ?? application.taskBudgetAmount}
                  bookingStatus={application.bookingStatus ?? 'CONFIRMED'}
                  onRefresh={onRefresh}
                  onStageChange={setMockStep}
                  onMoneyChange={setBookedMoney}
                />
                {/* The nguoi dang viec chuyen tu rail phai xuong cot chinh (2026-10-29, yeu cau
                    nguoi dung) - doi cho voi the "Ban se nhan", cung bo cuc voi the "Tasker nhan
                    viec" ben TaskDetailPage.tsx (Poster). */}
                <Card padding="var(--sp-5)">
                  <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-4)' }}>Người đăng việc</h2>
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                      <PosterAvatarButton accountId={application.posterId} name={application.posterName ?? 'Người đăng'} src={posterProfile?.avatarUrl ?? undefined} size={56} />
                      <span style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{application.posterName ?? 'Người đăng việc'}</span>
                    </div>
                    {posterProfile?.phone && (
                      <div style={{ textAlign: 'right' }}>
                        <div className="tc-label">Số điện thoại</div>
                        <div className="tc-num" style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{posterProfile.phone}</div>
                      </div>
                    )}
                  </div>
                  <p style={{ margin: 'var(--sp-3) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Hãy trao đổi qua tin nhắn trong TaskConnect để mọi thoả thuận về giá được lưu lại làm bằng chứng khi có tranh chấp.
                  </p>
                </Card>
              </>
            ) : isEnded && ended ? (
              <Card tone="sunken" padding="var(--sp-5)" className="flex flex-col gap-4">
                <div className="flex items-center gap-2 tc-label">
                  <Icon name={ended.icon} size={15} />
                  Ứng tuyển đã đóng
                </div>
                <div>
                  <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0, marginBottom: 'var(--sp-2)' }}>{ended.title}</h2>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>{ended.body}</p>
                </div>

                {ended.reason && (
                  <Alert tone={application.taskStatus === 'REJECTED' ? 'danger' : 'info'} title={application.taskStatus === 'REJECTED' ? 'Lý do từ chối' : 'Lý do huỷ'}>
                    {ended.reason}
                  </Alert>
                )}

                <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)' }} />

                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <span style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
                      borderRadius: '50%', background: 'var(--teal-50)', color: 'var(--brand)', flexShrink: 0,
                    }}
                    >
                      <Icon name={application.initiatedBy === 'POSTER' ? 'mail' : 'send'} size={14} />
                    </span>
                    <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>
                      {/* Don do POSTER tao (loi moi truc tiep) thi moc dau tien khong phai "ban
                          gui ung tuyen" ma la "nguoi dang moi ban" - them 2026-11-16. */}
                      {application.initiatedBy === 'POSTER'
                        ? `${application.posterName ?? 'Người đăng'} mời bạn nhận việc`
                        : 'Bạn gửi ứng tuyển'}
                      {appliedPriceAmount != null ? ` · ${formatVnd(appliedPriceAmount)}` : ''}
                    </span>
                    <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatChatTime(application.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
                      borderRadius: '50%', background: 'var(--paper-2)', color: 'var(--text-muted)', flexShrink: 0,
                    }}
                    >
                      <Icon name={ended.icon} size={14} />
                    </span>
                    <span style={{ flex: 1, fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>{ended.endLabel}</span>
                    {ended.endAt && (
                      <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatChatTime(ended.endAt)}</span>
                    )}
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Trường hợp này không ảnh hưởng điểm uy tín của bạn.
                </p>
              </Card>
            ) : (
              <>
                {application.status === 'TIME_CHANGED_NEEDS_RECONFIRM' && application.taskStatus === 'OPEN' && (
                  // The thay cho Alert chung chung truoc day (yeu cau nguoi dung 2026-10-12) -
                  // cho Tasker Tiep tuc/Rut ung tuyen NGAY tai day thay vi chi doc thong bao roi
                  // phai tim nut "Van nhan viec" o the "Ung tuyen cua ban" ben duoi. previousScheduledAt
                  // tu BE (xem MyApplicationResponse.java) - null neu chua tung doi gio (khong nen
                  // xay ra khi status nay, nhung van fallback an toan).
                  <Card tone="brand" padding="var(--sp-5)" className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 tc-label">
                      <Icon name="calendar-clock" size={15} />
                      Cần bạn xác nhận
                    </div>
                    <div>
                      <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0, marginBottom: 'var(--sp-2)' }}>
                        {application.timeChangePending && application.priceRejectionPending
                          ? `Người đăng đã ${application.previousScheduledAt ? 'đổi giờ' : 'chốt giờ'} và từ chối đề xuất giá`
                          : application.priceRejectionPending
                            ? 'Người đăng đã từ chối đề xuất giá của bạn'
                            : application.previousScheduledAt
                              ? 'Người đăng đã đổi giờ làm việc'
                              : 'Người đăng đã chốt giờ làm việc'}
                      </h2>
                      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                        Bạn cần xác nhận vẫn nhận việc thì {application.posterName ?? 'người đăng'} mới chọn được bạn.
                      </p>
                    </div>
                    {application.priceRejectionPending && (
                      <div style={{ padding: 'var(--sp-3)', borderRadius: 'var(--r-md)', border: 'var(--bw) solid var(--border)', background: 'var(--surface-card)' }}>
                        <div className="tc-label" style={{ marginBottom: 4 }}>Giá chốt nếu bạn tiếp tục</div>
                        <div className="tc-num" style={{ fontSize: 'var(--fs-body-lg)', fontWeight: 'var(--fw-black)' }}>
                          {application.taskBudgetAmount != null ? formatVnd(application.taskBudgetAmount) : 'Theo thoả thuận'}
                        </div>
                        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.5 }}>
                          Theo ngân sách người đăng đã đăng. Bạn cũng có thể đề xuất một mức giá khác trong tin nhắn.
                        </div>
                      </div>
                    )}
                    {application.timeChangePending && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 'var(--sp-3)' }}>
                      <div style={{ padding: 'var(--sp-3)', borderRadius: 'var(--r-md)', border: 'var(--bw) solid var(--border)', background: 'var(--surface-card)' }}>
                        <div className="tc-label" style={{ marginBottom: 4 }}>Giờ cũ</div>
                        <div
                          className="tc-num"
                          style={{
                            fontSize: 'var(--fs-body-lg)', fontWeight: 'var(--fw-bold)', color: 'var(--text-muted)',
                            textDecoration: application.previousScheduledAt ? 'line-through' : 'none',
                          }}
                        >
                          {application.previousScheduledAt ? formatDateTime(application.previousScheduledAt) : 'Thỏa thuận'}
                        </div>
                      </div>
                      <div style={{ padding: 'var(--sp-3)', borderRadius: 'var(--r-md)', border: 'var(--bw) solid var(--border-brand)', background: 'var(--surface-card)' }}>
                        <div className="tc-label" style={{ marginBottom: 4 }}>Giờ mới</div>
                        <div className="tc-num" style={{ fontSize: 'var(--fs-body-lg)', fontWeight: 'var(--fw-black)' }}>
                          {application.taskScheduledAt ? formatDateTime(application.taskScheduledAt) : 'Chưa xác định'}
                        </div>
                      </div>
                    </div>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <Button icon="check" disabled={busy} onClick={handleReconfirm}>{busy ? 'Đang xác nhận…' : 'Vẫn nhận việc'}</Button>
                      <Button variant="secondary" icon="undo-2" disabled={busy} onClick={() => setConfirmWithdrawOpen(true)}>Rút ứng tuyển</Button>
                    </div>
                    <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      Rút ứng tuyển vì thay đổi này không ảnh hưởng điểm uy tín.
                      {application.timeChangePending && !application.priceRejectionPending && ' Giá và đề xuất giá của bạn vẫn giữ nguyên nếu tiếp tục.'}
                    </p>
                  </Card>
                )}

                <Card padding="var(--sp-5)" className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 tc-label">
                      <Icon name="clock" size={15} />
                      Tiến độ ứng tuyển
                    </div>
                    <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0 }}>{nextStep.title}</h2>
                    <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>{nextStep.body}</p>
                  </div>

                  <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)' }} />

                  <div className="flex flex-col gap-3">
                    {nextStep.startLabel && nextStep.startIcon && (
                      <div className="flex items-center gap-3">
                        <span style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
                          borderRadius: '50%', background: 'var(--teal-50)', color: 'var(--brand)', flexShrink: 0,
                        }}
                        >
                          <Icon name={nextStep.startIcon} size={14} />
                        </span>
                        <span style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>{nextStep.startLabel}</span>
                        <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatChatTime(application.createdAt)}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <span style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
                        borderRadius: '50%', border: 'var(--bw) solid var(--border)', color: 'var(--text-muted)', flexShrink: 0,
                      }}
                      >
                        <Icon name={nextStep.pendingIcon} size={14} />
                      </span>
                      <span style={{ flex: 1, fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>{nextStep.pendingLabel}</span>
                    </div>
                  </div>
                </Card>

                <PriceNegotiationPanel
                  applicationId={application.applicationId}
                  posterName={application.posterName}
                  taskBudgetAmount={application.taskBudgetAmount}
                  applicationCreatedAt={application.createdAt}
                  onChanged={onRefresh}
                  onAppliedPriceChange={setAppliedPriceAmount}
                />

                <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0 }}>
                      {isOpenInvite ? 'Lời mời của người đăng' : 'Ứng tuyển của bạn'}
                    </h2>
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                      {isOpenInvite ? 'Mời lúc ' : 'Gửi lúc '}{formatDateTime(application.createdAt)}
                    </span>
                  </div>

                  <div className="tc-cols-3" style={{ gap: 'var(--sp-3)' }}>
                    <div>
                      <div className="tc-label" style={{ marginBottom: 4 }}>
                        {priceSettled
                          ? 'Giá đã thống nhất'
                          : application.initiatedBy === 'POSTER' ? 'Giá người đăng đề nghị' : 'Giá bạn đề nghị'}
                      </div>
                      <div className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 'var(--fw-black)' }}>
                        {effectivePriceAmount != null ? formatVnd(effectivePriceAmount) : 'Thoả thuận'}
                      </div>
                      {/* Gia ban dau chi hien khi da bi gia chot thay the VA thuc su khac no -
                          giu lai moc "luc dau la bao nhieu" ma khong lam nguoi doc nham la gia
                          hien hanh (bao cao nguoi dung 2026-11-16). */}
                      {priceSettled && appliedPriceAmount != null && appliedPriceAmount !== effectivePriceAmount && (
                        <div style={{ marginTop: 4, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                          {application.initiatedBy === 'POSTER' ? 'Mời ban đầu ' : 'Ứng tuyển ban đầu '}
                          {formatVnd(appliedPriceAmount)}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="tc-label" style={{ marginBottom: 4 }}>Bạn nhận sau phí 8%</div>
                      <div className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)' }}>
                        {effectivePriceAmount != null ? formatVnd(effectivePriceAmount * (1 - PLATFORM_FEE_RATE)) : 'Thoả thuận'}
                      </div>
                    </div>
                    <div>
                      <div className="tc-label" style={{ marginBottom: 4 }}>So với ngân sách</div>
                      <div style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{budgetComparisonLabel}</div>
                    </div>
                  </div>

                  <div>
                    <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                      {application.initiatedBy === 'POSTER' ? 'Lời nhắn của người đăng' : 'Lời nhắn cho người đăng'}
                    </div>
                    {application.message ? (
                      <div style={{
                        fontSize: 'var(--fs-sm)', color: 'var(--text-body)', background: 'var(--bg-subtle)',
                        borderRadius: 'var(--r-md)', padding: 'var(--sp-3)',
                      }}
                      >
                        {application.message}
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                        {application.initiatedBy === 'POSTER' ? 'Người đăng không để lại lời nhắn.' : 'Bạn không để lại lời nhắn.'}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 flex-wrap" style={{ paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
                    {/* Nut "Nhan tin" chuyen len canh "Xem chi tiet" o header (yeu cau nguoi dung
                        2026-10-12), khong lap lai o day nua. */}
                    {application.status === 'NEEDS_RECONFIRM' && (
                      <Button size="sm" icon="refresh-cw" onClick={() => navigate(`/tim-viec/${application.taskId}`)}>Ứng tuyển lại</Button>
                    )}
                    {application.status === 'INQUIRING' && application.taskStatus === 'OPEN' && (
                      <>
                        {bankMissing && <div style={{ flexBasis: '100%' }}><BankLinkNotice /></div>}
                        <Button size="sm" icon="send" disabled={busy || bankMissing} title={bankMissing ? BANK_MISSING_HINT : undefined} onClick={handleApplyFromInquiry}>{busy ? 'Đang gửi…' : 'Ứng tuyển'}</Button>
                      </>
                    )}
                    {/* TIME_CHANGED_NEEDS_RECONFIRM: nut Tiep tuc/Rut ung tuyen da chuyen len the
                        "Can ban xac nhan" rieng o dau cot (yeu cau nguoi dung 2026-10-12), khong
                        lap lai o day nua. */}
                    {application.status === 'PENDING' && application.taskStatus === 'OPEN' && (
                      <Button variant="danger" size="sm" icon="undo-2" disabled={busy} onClick={() => setConfirmWithdrawOpen(true)}>{busy ? 'Đang rút…' : 'Rút ứng tuyển'}</Button>
                    )}
                    {/* Loi moi truc tiep cua Poster (them 2026-11-16): Nhan -> PENDING (ung vien
                        binh thuong, Poster van phai chon), Tu choi -> DECLINED. Khong lam dialog
                        xac nhan cho "Tu choi" vi Tasker chu dong tu choi loi moi khong mat gi -
                        khac voi "Rut ung tuyen" (don da gui, Poster co the dang xem xet). */}
                    {isOpenInvite && (
                      <>
                        <Button size="sm" icon="check" disabled={busy} onClick={handleAcceptInvite}>{busy ? 'Đang gửi…' : 'Nhận lời mời'}</Button>
                        <Button variant="secondary" size="sm" icon="x" disabled={busy} onClick={handleDeclineInvite}>Từ chối</Button>
                      </>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {isOpenInvite
                      ? `Nhận lời mời chỉ đưa bạn vào danh sách ứng viên — người đăng vẫn phải xác nhận chọn bạn và chọn phương thức thanh toán trước khi việc được giao. ${
                          priceSettled
                            ? 'Giá bên trên là mức hai bên đã thống nhất, vẫn đề xuất lại được qua khung thương lượng giá.'
                            : 'Giá bên trên là giá người đăng đề nghị, vẫn thương lượng lại được qua tin nhắn.'}`
                      : 'Ứng tuyển đã gửi không sửa trực tiếp được — giá chỉ đổi qua thương lượng với người đăng. Rút ứng tuyển trước khi được chọn không ảnh hưởng điểm uy tín.'}
                  </p>
                </Card>
              </>
            )}
          </div>

          <div className="flex flex-col gap-4" style={{ position: 'sticky', top: 'var(--sp-5)' }}>
            {isEnded ? (
              <Card tone="sunken" padding="var(--sp-5)">
                <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                  <Icon name="wallet" size={15} />
                  Không có khoản nào
                </div>
                <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', color: 'var(--text-muted)', marginBottom: 'var(--sp-3)' }}>
                  0 đ
                </div>
                <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Bạn chưa được chọn nên chưa có tiền nào được lưu trên hệ thống cho bạn.
                </p>
                <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)', margin: 'var(--sp-4) 0' }} />
                <DataRow label="Lưu trên hệ thống cho bạn" value="0 đ" numeric />
                <DataRow label="Phí nền tảng" value="0 đ" numeric />
                <DataRow label="Bạn nhận" value="0 đ" numeric strong />
                <p style={{ margin: 0, marginTop: 'var(--sp-3)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Phí nền tảng chỉ tính khi bạn được chọn và việc hoàn tất.
                </p>
              </Card>
            ) : application.hasBooking ? (
              // The "Ban se nhan" o rail (2026-10-29, yeu cau nguoi dung, theo mau tham khao) - doi
              // cho voi the nguoi dang viec (nay o cot chinh). So lieu lay tu PostAssignmentFlow qua
              // onMoneyChange: phi tinh tren requiredTotal (gia chot + phat sinh da duyet), khop
              // BookingFacadeImpl.confirmCompletion() ben BE (phi tren heldAmount that luc giai ngan).
              bookedMoney && (
                <>
                  <Card tone="money" padding="var(--sp-5)">
                    <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                      <Icon name="hand-coins" size={15} />
                      {released ? 'Bạn đã nhận' : 'Bạn sẽ nhận'}
                    </div>
                    <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                      {bookedMoney.isCash
                        ? formatVnd(bookedMoney.requiredTotal)
                        : (bookedMoney.net != null ? formatVnd(bookedMoney.net) : 'Đang tính…')}
                    </div>
                    <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      {bookedMoney.isCash
                        ? released
                          ? 'Người đăng đã trả trực tiếp cho bạn, hệ thống không giữ khoản này. Phí nền tảng bạn tự nộp cho TaskConnect.'
                          : 'Người đăng trả trực tiếp cho bạn, hệ thống không giữ khoản này. Phí nền tảng bạn tự nộp cho TaskConnect sau khi người đăng xác nhận hoàn tất.'
                        : released
                          ? 'Tiền đã được chuyển về tài khoản ngân hàng đã liên kết của bạn sau khi người đăng xác nhận hoàn tất.'
                          : `Người đăng đã lưu ${formatVnd(bookedMoney.heldAmount)} trên hệ thống. Tiền về tài khoản ngân hàng đã liên kết của bạn khi người đăng xác nhận hoàn tất.`}
                    </p>
                    <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                    <DataRow label="Giá đã chốt" value={formatVnd(bookedMoney.feeBase)} numeric />
                    {!bookedMoney.isCash && (
                      <DataRow label="Phát sinh đã duyệt" value={`+${formatVnd(bookedMoney.approvedExtraTotal)}`} numeric />
                    )}
                    {bookedMoney.fee != null && bookedMoney.feeRate != null && (
                      <DataRow
                        label={`Phí nền tảng ${Math.round(bookedMoney.feeRate * 100)}%${bookedMoney.isCash ? ' (bạn nộp sau)' : ''}`}
                        value={`-${formatVnd(bookedMoney.fee)}`} numeric
                      />
                    )}
                    {bookedMoney.isCash && bookedMoney.net != null && (
                      <DataRow label="Bạn giữ lại sau phí" value={formatVnd(bookedMoney.net)} numeric strong />
                    )}
                  </Card>
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {bookedMoney.isCash
                      ? 'Phí nền tảng tính trên giá đã chốt. Bạn nộp cho TaskConnect sau khi người đăng xác nhận hoàn tất, quá hạn sẽ không nhận được việc mới.'
                      : 'Phí nền tảng trừ lúc thanh toán cho bạn, tính trên tổng tiền người đăng trả (giá đã chốt cộng phát sinh đã duyệt).'}
                  </p>
                </>
              )
            ) : priceBase != null ? (
              <Card tone="money" padding="var(--sp-5)">
                <div className="flex items-center gap-2 tc-label" style={{ marginBottom: 'var(--sp-2)' }}>
                  <Icon name="wallet" size={15} />
                  Bạn sẽ nhận nếu được chọn
                </div>
                <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 'var(--fw-black)', marginBottom: 'var(--sp-3)' }}>
                  {formatVnd(priceBase * (1 - PLATFORM_FEE_RATE))}
                </div>
                <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Tính trên giá {application.agreedPriceAmount != null ? 'đã thống nhất' : 'người đăng đưa ra'}. Phí nền tảng 8% chỉ áp dụng trên giá ban đầu — chi phí phát sinh sau này không tính phí.
                </p>
                <div style={{ borderTop: 'var(--bw) dashed var(--amber-300)', margin: 'var(--sp-4) 0' }} />
                <DataRow label="Giá đề nghị" value={formatVnd(priceBase)} numeric />
                <DataRow label="Phí nền tảng 8%" value={`-${formatVnd(priceBase * PLATFORM_FEE_RATE)}`} numeric />
                <DataRow label="Bạn nhận" value={formatVnd(priceBase * (1 - PLATFORM_FEE_RATE))} numeric strong />
              </Card>
            ) : (
              <Card padding="var(--sp-5)">
                <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Bạn sẽ nhận nếu được chọn</div>
                <span style={{
                  display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 'var(--fs-h3)',
                  fontWeight: 'var(--fw-bold)', color: 'var(--amber-700)',
                }}
                >
                  <Icon name="handshake" size={20} />
                  Thoả thuận trực tiếp
                </span>
                <p style={{ margin: 0, marginTop: 'var(--sp-1)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                  Mức tiền sẽ chốt qua trao đổi giá với người đăng.
                </p>
              </Card>
            )}

            {/* The nguoi dang viec o trang thai hoi them/ung tuyen nam duoi the tien o rail (2026-11-11, yeu
                cau nguoi dung); viec da ASSIGNED (hasBooking) giu nguyen, the nay van o cot chinh. */}
            {!isEnded && !application.hasBooking && (
              <Card padding="var(--sp-5)">
                <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-4)' }}>Người đăng việc</h2>
                <div className="flex items-center gap-3">
                  <PosterAvatarButton accountId={application.posterId} name={application.posterName ?? 'Người đăng'} size={56} />
                  <span style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{application.posterName ?? 'Người đăng việc'}</span>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      {infoOpen && (
        <DialogViewport>
          <Dialog title={application.taskTitle} subtitle={application.categoryName} onClose={() => setInfoOpen(false)} style={{ maxWidth: 640 }}>
            <div style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}>
              <div className="flex flex-col gap-4">
                {application.taskImageUrls.length > 0 && (
                  <Button
                    variant="secondary" size="sm" icon="image"
                    onClick={() => lightbox.open(application.taskImageUrls, 0)}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    Xem ảnh ({application.taskImageUrls.length})
                  </Button>
                )}
                <p style={{ fontSize: 'var(--fs-body)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{application.taskDescription}</p>
                <DataRow label="Địa chỉ" value={application.taskAddressText} />
                {application.taskLocationType && <DataRow label="Loại địa điểm" value={LOCATION_TYPE_LABELS[application.taskLocationType]} />}
                {application.taskArrivalNotes && <DataRow label="Lưu ý khi tới nơi" value={application.taskArrivalNotes} />}
                <DataRow label="Tình trạng vật tư" value={SUPPLIES_STATUS_LABELS[application.taskSuppliesStatus]} />
                {application.taskSuppliesNote && <DataRow label="Mô tả thêm về vật tư" value={application.taskSuppliesNote} />}
                <DataRow label={application.taskBudgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'} value={formatBudget(application.taskBudgetAmount)} numeric />
                {/* Gio hen = gio Tasker CO MAT tai noi lam viec (quyet dinh nguoi dung 2026-11-04). */}
                <DataRow label="Có mặt lúc" value={application.taskScheduledAt ? formatDateTime(application.taskScheduledAt) : 'Chưa xác định'} />
                <DataRow label="Ứng tuyển lúc" value={formatDateTime(application.createdAt)} />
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

      {scheduleConflictDialog}

      {confirmWithdrawOpen && (
        <DialogViewport>
          <Dialog
            title="Rút ứng tuyển việc này?"
            subtitle="Người đăng việc sẽ không còn thấy bạn trong danh sách ứng viên. Bạn có thể ứng tuyển lại nếu việc vẫn đang mở."
            onClose={() => setConfirmWithdrawOpen(false)}
            footer={(
              <>
                <Button variant="secondary" style={{ flex: 1 }} onClick={() => setConfirmWithdrawOpen(false)} disabled={busy}>Đóng</Button>
                <Button variant="danger" style={{ flex: 1 }} disabled={busy} onClick={handleWithdraw}>
                  {busy ? 'Đang rút…' : 'Rút ứng tuyển'}
                </Button>
              </>
            )}
          />
        </DialogViewport>
      )}
    </AppShell>
  )
}

/**
 * Chi tiet 1 viec + form gui ung tuyen (UC10) - Tasker. Viec goi that qua getFeedTask() (module
 * Task, khong con la findMockFeedJob - xem docs/TASK-MODULE-SPLIT.md), yeu cau chung chi va
 * trang thai KYC cung la DU LIEU THAT (listCertificateRequirements, getMyCertifications,
 * useTaskerEligibility). "Thoi gian ban co the toi" (proposedArrivalText) van BO khoi form (yeu
 * cau nguoi dung truoc do). "Gia ban de xuat" da BO truoc do, THEM LAI 2026-09-30 (yeu cau nguoi
 * dung) duoi dang 2 lua chon o "Muc tien ban nhan": chap nhan nguyen gia/thoa thuan sau (mac
 * dinh, KHONG gui proposedPrice) hoac "De nghi mot muc khac" (bat buoc nhap ca gia va ly do,
 * priceProposalValid chan nut Gui ung tuyen neu thieu 1 trong 2 - BE con chan lai lan nua qua
 * PRICE_REASON_REQUIRED). Lua chon nay CHI ap dung cho Gui ung tuyen - "Nhan tin hoi them"
 * (handleInquire) giu nguyen khong doi. Dieu kien chung chi la OR, khong phai AND - chi can
 * DUYET 1 TRONG SO cac chung chi yeu cau cho danh muc nay la du dieu kien (khong bat buoc co du
 * tat ca), va chan nut Gui ung tuyen khi KYC chua VERIFIED. Nut "Xem ho so nguoi dang" van
 * disabled - khong phai vi thieu accountId that nua
 * (job.posterId gio la that) ma vi module Review chua ton tai, chua co diem uy tin de hien thi
 * dang hoang, xem TaskFeedItemResponse. Chi role TASKER vao duoc (RoleGuard o App.tsx).
 * locationType/arrivalNotes/suppliesStatus/suppliesNote (2026-09-14) hien bang DataRow, an
 * han khi null/rong - cung du lieu Poster da khai bao luc dang viec (PostTaskPage.tsx).
 * Mo rong 2026-10-05: neu Tasker da co don ung tuyen cho task nay (getMyApplications(), xem
 * "myApp" ben duoi), trang hien nhanh AppliedJobView (quan ly don/PostAssignmentFlow) thay cho
 * toan bo form ung tuyen - ApplicationRow/ApplicationDetailDialog cua TaskerJobsPage.tsx dieu
 * huong "Xem chi tiet"/"Vao viec" sang day thay vi mo dialog tai cho.
 */
// Trang thai don ung tuyen KHONG chan tao don moi - khop BLOCKING_APPLICATION_STATUSES ben BE
// (TaskApplicationService.java, sau khi bo unique constraint task_id+tasker_id o V33).
// INVITE_REVOKED them 2026-11-16 cung dot hop nhat luong moi: BE chu y KHONG dua trang thai nay
// vao BLOCKING_APPLICATION_STATUSES (Poster tu rut lai y dinh, khong co ly do chan Tasker), nen
// thieu o day la FE tu chan nut "Gui ung tuyen" trong khi BE van cho - Tasker bi ket o the don
// da thu hoi, khong ung tuyen thuong duoc. KHONG dua CANCELLED vao day du BE cung khong chan:
// task da bi huy thi khong con OPEN, trang nay khong bao gio toi buoc ung tuyen moi.
const NON_BLOCKING_APPLICATION_STATUSES = new Set([
  'WITHDRAWN', 'REJECTED_AUTO', 'INVITE_EXPIRED', 'INVITE_REVOKED',
])

// Cac loai push WebSocket khien don cua Tasker thay doi trong luc dang mo san trang nay - xem
// Javadoc useEffect doc lastNotificationPush ben duoi (TaskerJobDetailPage). TASK_ASSIGNED
// (them 2026-10-17, yeu cau nguoi dung) - Poster vua "Chon nguoi nay" (UC11): refreshMyApp() lay
// lai hasBooking=true, AppliedJobView tu chuyen sang PostAssignmentFlow thay vi phai F5.
// TASK_CANCELLED (them 2026-10-17, audit toan bo "realtime khi dang mo chi tiet viec" theo yeu
// cau nguoi dung) - Poster huy ca cong viec luc Tasker dang mo san trang nay (chi xay ra khi don
// con dang PENDING/INQUIRING/INVITED/TIME_CHANGED_NEEDS_RECONFIRM, xem
// TaskService.cancelTask()/ACTIVE_STATUSES_ON_TASK_CANCEL): endedCopy() da co san nhanh CANCELLED,
// chi thieu realtime tu truoc gio.
const REALTIME_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_TIME_CHANGED_NEEDS_RECONFIRM', 'TASK_APPLICATION_REJECTED', 'TASK_APPLICATION_REJECTED_AUTO',
  'TASK_APPLICATION_REJECTED_BY_ADMIN', 'TASK_ASSIGNED', 'TASK_CANCELLED', 'TASK_EXPIRED', 'TASK_OVERDUE_APPLICANT',
])

export function TaskerJobDetailPage() {
  const { jobId } = useParams()
  // Hop thoai ho so cong khai cua Poster mo tu nut "Xem ho so nguoi dang" o rail (avatar tu mo hop thoai rieng).
  const [posterDialogOpen, setPosterDialogOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  // Khi dieu huong tu 1 the don ung tuyen cu the o "Viec cua toi" (TaskerJobsPage.tsx), ta
  // truyen applicationId qua route state de xem LAI dung don do (ke ca da WITHDRAWN) - phan biet
  // voi viec bam vao the viec tu trang "Tim viec" (TaskerFeedPage.tsx), nghia la muon ung tuyen
  // MOI, khong co applicationId cu the nao (them 2026-10-13).
  const viewApplicationId = (location.state as { applicationId?: string } | null)?.applicationId
  const [job, setJob] = useState<TaskFeedItemResponse | null | undefined>(undefined)
  const { ready, categories, kycStatus, kycVerified } = useTaskerEligibility()
  const lightbox = useImageLightbox()
  const { guard: guardScheduleConflict, dialog: scheduleConflictDialog } = useScheduleConflictGuard()

  // Da co don ung tuyen cho task nay chua (them 2026-10-05) - neu co, trang nay hien nhanh
  // "quan ly don da co" (AppliedJobView) thay cho form ung tuyen ben duoi, bat ke getFeedTask()
  // (danh cho luot "chua ung tuyen") co tim thay task hay khong - vd mot khi da duoc chon
  // (hasBooking) task co the khong con browse duoc nua nhung don ung tuyen van con that.
  //
  // Sau khi bo unique constraint (task_id, tasker_id) o BE (V33), mot task co the co NHIEU don
  // ung tuyen qua cac lan (vd rut ung tuyen roi ung tuyen lai) - phai lay don MOI NHAT theo
  // createdAt, khong duoc .find() lay don dau tien tim thay (them 2026-10-13, sua loi trang chi
  // tiet "ket dinh" vao don da rut vinh vien). Va don moi nhat chi buoc hien AppliedJobView neu
  // trang thai do THUC SU con chan ung tuyen moi (xem NON_BLOCKING_APPLICATION_STATUSES) -
  // nguoc lai phai roi xuong form ung tuyen binh thuong vi BE van cho tao don moi. Ngoai le: neu
  // co viewApplicationId (xem tren) thi luon hien dung don do, bat ke co chan hay khong, vi day
  // la y dinh "xem lai don cu" chu khong phai "ung tuyen moi".
  const [myApp, setMyApp] = useState<MyApplicationResponse | null | undefined>(undefined)
  const refreshMyApp = () => {
    if (!jobId) { setMyApp(null); return }
    getMyApplications()
      .then((apps) => {
        if (viewApplicationId) {
          setMyApp(apps.find((a) => a.applicationId === viewApplicationId) ?? null)
          return
        }
        const latest = apps
          .filter((a) => a.taskId === jobId)
          .reduce<MyApplicationResponse | null>((acc, a) => (
            !acc || new Date(a.createdAt).getTime() > new Date(acc.createdAt).getTime() ? a : acc
          ), null)
        setMyApp(latest && !NON_BLOCKING_APPLICATION_STATUSES.has(latest.status) ? latest : null)
      })
      .catch(() => setMyApp(null))
  }
  useEffect(refreshMyApp, [jobId, viewApplicationId])

  // Co thay doi anh huong don cua Tasker trong luc dang mo san trang chi tiet viec nay (WebSocket,
  // xem useAppShellSocket.ts) - tu lam moi don de the tuong ung hien ngay, khong bat Tasker phai
  // F5 (quyet dinh nguoi dung "man hinh dang mo tu cap nhat", cung co che voi TaskCandidatesPage.tsx,
  // xem docs/adr/ADR-005). Mo rong 2026-10-17 (yeu cau nguoi dung): ngoai TIME_CHANGED_NEEDS_RECONFIRM
  // (Poster doi gio), them 3 loai REJECTED (xem REALTIME_REFRESH_TYPES o dau file) - Poster tu
  // choi thu cong/chon nguoi khac/Admin tu choi ca cong viec - de the "Ung tuyen da dong"
  // (endedCopy) hien ngay thay vi phai reload thu cong.
  const lastNotificationPush = useNotificationStore((state) => state.lastPush)
  useEffect(() => {
    if (lastNotificationPush && REALTIME_REFRESH_TYPES.has(lastNotificationPush.type) && lastNotificationPush.taskId === jobId) {
      refreshMyApp()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastNotificationPush])

  const [requirements, setRequirements] = useState<CategoryCertificateRequirementResponse[] | null>(null)
  const [myCertifications, setMyCertifications] = useState<CertificationDetailResponse[] | null>(null)
  const [loadError, setLoadError] = useState('')
  // BE chan Gui ung tuyen (KHONG chan Hoi them) khi chua co tai khoan ngan hang VERIFIED - bao truoc o day.
  const { bankMissing } = useBankLinked()
  const [message, setMessage] = useState('')
  // "Muc tien ban nhan" (2026-09-30) - mac dinh 'accept' (nguyen gia nguoi dang ghi, hoac thoa
  // thuan sau neu budgetAmount null), KHONG gui proposedPrice/priceReason. 'propose' bat buoc
  // ca proposedPrice va priceReason (xem priceProposalValid), CHI anh huong Gui ung tuyen -
  // Nhan tin hoi them (handleInquire) khong doc 2 state nay. proposedPrice nhap theo DON VI
  // NGHIN dong (giong budget cua PostTaskPage.tsx/EditTaskDialog.tsx - go "50" nghia la
  // 50.000 d, xem formatThousandVnd/BUDGET_MIN_THOUSAND/BUDGET_MAX_THOUSAND o utils/taskForm.ts),
  // nhan 1000 luc gui request de khop don vi dong nguyen ben BE.
  const [priceChoice, setPriceChoice] = useState<'accept' | 'propose'>('accept')
  const [proposedPrice, setProposedPrice] = useState('')
  const [priceReason, setPriceReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [inquiring, setInquiring] = useState(false)
  // true = vua phat hien Poster sua thong tin cong viec (UC07) ngay truoc luc gui ung tuyen/hoi
  // them - banner dang hien, job da duoc cap nhat gia tri moi nhat. Lan bam nut KE TIEP se gui
  // thang (khong kiem tra lai) vi Tasker da thay du lieu moi truoc khi quyet dinh tiep tuc -
  // canh bao NHE (khong chan cung), xem Javadoc refreshAndCheckStale().
  const [staleNotice, setStaleNotice] = useState(false)

  useEffect(() => {
    if (!jobId) { setJob(null); return }
    getFeedTask(jobId)
      .then(setJob)
      .catch((error) => {
        setJob(null)
        if (!(error instanceof ApiError && error.code === 'TSK-404-TASK_NOT_FOUND')) {
          setLoadError(error instanceof ApiError ? error.message : 'Không tải được việc này.')
        }
      })
  }, [jobId])

  // job.categoryId la id that (khong con categoryCode minh hoa), tra category that theo id.
  const category = job ? (categories ?? []).find((c) => c.id === job.categoryId) : undefined

  useEffect(() => {
    if (!category) return
    Promise.all([listCertificateRequirements(category.id), getMyCertifications(category.id)])
      .then(([reqs, certs]) => { setRequirements(reqs); setMyCertifications(certs) })
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được yêu cầu chứng chỉ.'))
  }, [category])

  if (myApp === undefined) {
    return (
      <AppShell navValue="feed" title="Chi tiết việc">
        <p style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Đang tải…</p>
      </AppShell>
    )
  }

  if (myApp) {
    return <AppliedJobView application={myApp} onRefresh={refreshMyApp} />
  }

  if (job === undefined) {
    return (
      <AppShell navValue="feed" title="Chi tiết việc">
        <p style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Đang tải…</p>
      </AppShell>
    )
  }

  if (!job) {
    return (
      <AppShell navValue="feed" title="Chi tiết việc">
        {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}
        <EmptyState icon="search-x" title="Không tìm thấy việc này" action={<Button onClick={() => navigate('/tim-viec')}>Về danh sách việc</Button>} />
      </AppShell>
    )
  }

  const requirementRows: RequirementRow[] = (requirements ?? []).map((requirement) => ({
    requirement,
    approved: (myCertifications ?? []).some((c) => c.certificateTypeId === requirement.certificateTypeId && c.status === 'APPROVED'),
  }))
  // OR, khong phai AND: chi can 1 trong so cac chung chi yeu cau cho danh muc nay duoc duyet
  // la du dieu kien (yeu cau nguoi dung) - neu khong co chung chi nao yeu cau thi khong chan.
  const hasRequiredCert = requirementRows.length === 0 || requirementRows.some((row) => row.approved)
  const certsReady = requirements != null && myCertifications != null
  const canApply = certsReady && kycVerified && hasRequiredCert

  // "De nghi mot muc khac" bat buoc CA 2: gia trong khoang [BUDGET_MIN_THOUSAND,
  // BUDGET_MAX_THOUSAND] va ly do khong rong (yeu cau nguoi dung 2026-09-30, hard block - khong
  // cho gui thieu/sai 1 trong 2). proposedPriceThousand la don vi NGHIN dong nguoi dung go
  // (giong budget cua PostTaskPage.tsx) - nhan 1000 luc gui request o handleApply(). Chon
  // 'accept' luon hop le.
  const proposedPriceThousand = Number(proposedPrice)
  const proposedPriceOutOfRange = proposedPrice.trim() !== ''
    && (Number.isNaN(proposedPriceThousand) || proposedPriceThousand < BUDGET_MIN_THOUSAND
      || proposedPriceThousand > BUDGET_MAX_THOUSAND)
  const priceProposalValid = priceChoice !== 'propose'
    || (proposedPrice.trim() !== '' && !proposedPriceOutOfRange && priceReason.trim().length > 0)

  // So 6 truong Poster sua duoc (UC07) giua ban dang hien thi (current) va ban vua tai lai
  // (fresh) - dung truoc luc gui ung tuyen/hoi them, KHONG dung de hien thi thuong (chi goi luc
  // bam nut). title/description/anh/addressText khoa cung vinh vien nen khong can so.
  const hasEditableInfoChanged = (current: TaskFeedItemResponse, fresh: TaskFeedItemResponse): boolean => (
    current.locationType !== fresh.locationType
      || current.arrivalNotes !== fresh.arrivalNotes
      || current.suppliesStatus !== fresh.suppliesStatus
      || current.suppliesNote !== fresh.suppliesNote
      || current.budgetAmount !== fresh.budgetAmount
      || current.scheduledAt !== fresh.scheduledAt
  )

  /**
   * Kiem tra ngam ngay TRUOC luc thuc su gui ung tuyen/hoi them - Poster co the vua sua thong
   * tin (UC07) sau khi Tasker mo trang nay, ma trang khong tu dong lam moi (getFeedTask() chi
   * goi 1 lan luc mount). Canh bao NHE (theo yeu cau nguoi dung, khong chan cung): neu phat
   * hien khac, cap nhat lai "job" ve gia tri moi nhat + hien banner roi DUNG LAI (chua gui) -
   * Tasker xem lai thong tin moi rong bam nut (Ung tuyen hoac Hoi them, doc lap voi nhau) mot
   * lan nua moi thuc su gui: luc do "job" da la gia tri moi nhat nen lan kiem tra ke tiep se tu
   * thay khong con khac biet va cho qua - KHONG dung co bypass rieng, tranh truong hop bam nut
   * A bi canh bao roi bam nut B lai bo qua kiem tra vi con "nho" trang thai cua nut A. Task
   * khong con OPEN nua (da bi giao/huy) thi coi nhu khong con tim thay, dong bo voi cach !job
   * hien EmptyState o tren. Loi mang khac (khong phai TASK_NOT_FOUND) thi khong chan - de request
   * gui thuc su quyet dinh, BE van la nguon xac nhan cuoi cung.
   */
  const refreshAndCheckStale = async (): Promise<boolean> => {
    try {
      const fresh = await getFeedTask(job.id)
      if (hasEditableInfoChanged(job, fresh)) {
        setJob(fresh)
        setStaleNotice(true)
        return false
      }
      setStaleNotice(false)
      return true
    } catch (error) {
      if (error instanceof ApiError && error.code === 'TSK-404-TASK_NOT_FOUND') {
        setJob(null)
        return false
      }
      return true
    }
  }

  const handleApply = async () => {
    if (!(await refreshAndCheckStale())) return
    // Canh bao mem trung gio truoc khi gui ung tuyen that (xem useScheduleConflictGuard).
    guardScheduleConflict(job.id, submitApplication)
  }

  /** Gui ung tuyen that sau khi da qua buoc canh bao trung gio (hoac khong trung gio). */
  const submitApplication = () => {
    setSubmitting(true)
    applyToTask(job.id, {
      message: message || undefined,
      proposedPrice: priceChoice === 'propose' ? proposedPriceThousand * 1000 : undefined,
      priceReason: priceChoice === 'propose' ? priceReason.trim() : undefined,
    })
      .then(() => {
        setSubmitted(true)
        useToastStore.getState().pushToast('success', 'Đã gửi ứng tuyển. Chờ người đăng xác nhận.')
      })
      .catch((error) => {
        useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi ứng tuyển thất bại, thử lại sau.')
      })
      .finally(() => setSubmitting(false))
  }

  // "Hoi them" (INQUIRING) dung chung dieu kien VERIFIED voi "Gui ung tuyen" (canApply) - Tasker
  // phai co chung chi phu hop danh muc nay moi duoc mo kenh chat hoi truoc, khong rieng dieu
  // kien nao khac (UC16 muc 2). Thanh cong thi dieu huong thang sang khung chat vua mo.
  const handleInquire = async () => {
    if (!(await refreshAndCheckStale())) return
    setInquiring(true)
    createInquiry(job.id, message.trim())
      .then((application) => {
        useToastStore.getState().pushToast('success', 'Đã gửi yêu cầu hỏi thêm.')
        navigate(`/tin-nhan/${application.id}`, {
          state: { counterpartName: job.posterName, counterpartAvatarUrl: job.posterAvatarUrl },
        })
      })
      .catch((error) => {
        useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi yêu cầu hỏi thêm thất bại, thử lại sau.')
      })
      .finally(() => setInquiring(false))
  }

  return (
    <AppShell navValue="feed" title="Chi tiết việc" subtitle={category?.name ?? job.categoryName}>
      <Link
        to="/tim-viec"
        className="flex items-center gap-1"
        style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-link)', marginBottom: 'var(--sp-4)', width: 'fit-content' }}
      >
        <Icon name="arrow-left" size={15} />Về danh sách việc
      </Link>

      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div className="tc-cols-rail tc-cols-rail--lg" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
        <div className="flex flex-col gap-5">
          <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="brand" style={{ alignSelf: 'flex-start' }}>{category?.name ?? job.categoryName}</Badge>
              {job.urgent && <UrgentBadge />}
            </div>
            <h2 style={{ fontSize: 'var(--fs-h1)' }}>{job.title}</h2>
            <div className="flex gap-5 flex-wrap" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              <span className="flex items-center gap-1">
                <Icon name="map-pin" size={15} />
                {job.addressText}
                {job.distanceKm != null && ` · Cách ${formatDistance(job.distanceKm)}`}
              </span>
              <span className="flex items-center gap-1"><Icon name="clock" size={15} />{formatScheduleLabel(job.scheduledAt)}</span>
            </div>
            <p style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--text-body)', lineHeight: 1.6, maxWidth: 620 }}>{job.description}</p>

            {job.locationType && <DataRow label="Loại địa điểm" value={LOCATION_TYPE_LABELS[job.locationType]} />}
            {job.arrivalNotes && <DataRow label="Lưu ý khi tới nơi" value={job.arrivalNotes} />}
            <DataRow label="Tình trạng vật tư" value={SUPPLIES_STATUS_LABELS[job.suppliesStatus]} />
            {job.suppliesNote && <DataRow label="Mô tả thêm về vật tư" value={job.suppliesNote} />}

            {job.imageUrls.length > 0 && (
              <Button variant="secondary" size="sm" icon="image" style={{ alignSelf: 'flex-start' }} onClick={() => lightbox.open(job.imageUrls, 0)}>
                Xem ảnh ({job.imageUrls.length})
              </Button>
            )}

            <JobLifecycleTracker current={1} />
          </Card>

          <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
            <h3>Gửi ứng tuyển</h3>

            {ready && !kycVerified && (
              <KycStatus
                state={toKycStatusState(kycStatus)}
                reason="Bạn cần xác minh danh tính (KYC) trước khi ứng tuyển bất kỳ việc nào."
                action={<Button size="sm" variant="secondary" onClick={() => navigate('/xac-thuc-danh-tinh')}>Xác minh ngay</Button>}
              />
            )}

            {bankMissing && <BankLinkNotice />}

            {requirementRows.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="tc-label">Chứng chỉ cho việc này — chỉ cần có 1 trong số dưới đây</div>
                {requirementRows.map((row) => (
                  <div key={row.requirement.certificateTypeId} className="flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)', color: row.approved ? 'var(--text-body)' : 'var(--text-muted)' }}>
                    <Icon name={row.approved ? 'badge-check' : 'circle-alert'} size={16} />
                    {row.requirement.certificateTypeName}
                    <Badge tone={row.approved ? 'success' : 'danger'}>{row.approved ? 'Đã có' : 'Chưa chứng minh'}</Badge>
                  </div>
                ))}
              </div>
            )}

            {certsReady && !hasRequiredCert && (
              <Alert
                tone="danger"
                title="Chưa đủ điều kiện để ứng tuyển"
                action={<Button size="sm" icon="upload" onClick={() => navigate('/ho-so-nang-luc')}>Tải chứng chỉ lên</Button>}
              >
                Việc này cần ít nhất 1 trong {requirementRows.length} chứng chỉ ở trên được duyệt. Gửi bản chụp để thẩm định — thường xong trong 1–3 ngày làm việc.
              </Alert>
            )}

            {staleNotice && (
              <Alert tone="warning" title="Thông tin công việc vừa được cập nhật">
                Người đăng vừa sửa lại một số thông tin — trang đã tự tải lại nội dung mới nhất ở trên. Xem lại rồi bấm nút bên dưới một lần nữa nếu bạn vẫn muốn tiếp tục.
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <div className="tc-label">Mức tiền bạn nhận</div>
              <Card
                tone={priceChoice === 'accept' ? 'brand' : 'plain'} interactive padding="var(--sp-4)"
                style={{ cursor: submitted ? 'default' : 'pointer' }}
                onClick={() => !submitted && setPriceChoice('accept')}
              >
                <Radio
                  name="price-choice" value="accept" checked={priceChoice === 'accept'} disabled={submitted}
                  onChange={() => setPriceChoice('accept')}
                  label={job.budgetAmount != null ? `Nhận đúng ${formatVnd(job.budgetAmount)} như người đăng ghi` : 'Thoả thuận giá sau'}
                  description={job.budgetAmount != null
                    ? 'Không cần lý do. Người đăng chọn bạn là giá chốt ngay.'
                    : 'Trao đổi giá phù hợp với người đăng sau khi ứng tuyển.'}
                />
              </Card>
              <Card
                tone={priceChoice === 'propose' ? 'brand' : 'plain'} interactive padding="var(--sp-4)"
                style={{ cursor: submitted ? 'default' : 'pointer' }}
                onClick={() => !submitted && setPriceChoice('propose')}
              >
                <Radio
                  name="price-choice" value="propose" checked={priceChoice === 'propose'} disabled={submitted}
                  onChange={() => setPriceChoice('propose')}
                  label="Đề nghị một mức khác"
                  description="Không giới hạn mức đề nghị, nhưng bắt buộc kèm lý do — người đăng thấy cả hai con số và lý do của bạn."
                />
              </Card>
            </div>

            {priceChoice === 'propose' && (
              <div className="flex gap-3 flex-wrap">
                <Field
                  label="Mức bạn đề nghị"
                  hint="Nhập theo đơn vị nghìn đồng — vd nhập 50 nghĩa là 50.000 đ."
                  error={proposedPriceOutOfRange ? BUDGET_RANGE_MESSAGE : undefined}
                  style={{ flex: '1 1 280px', minWidth: 280 }}
                >
                  <Input
                    numeric inputMode="numeric"
                    suffix={proposedPrice ? formatThousandVnd(proposedPrice) : 'nghìn đ'}
                    value={proposedPrice}
                    onChange={(e) => setProposedPrice(e.target.value.replace(/\D/g, ''))}
                    disabled={submitted}
                    error={proposedPriceOutOfRange}
                  />
                  <QuickAmountChips value={proposedPrice} onChange={setProposedPrice} disabled={submitted} />
                </Field>
                <Field
                  label="Lý do đề nghị khác mức người đăng ghi"
                  hint="Bắt buộc. Lý do này được lưu vào lịch sử giá của công việc."
                  style={{ flex: '2 1 260px', minWidth: 260 }}
                >
                  <Textarea
                    rows={2} placeholder="Vòi gắn tường phải tháo cả cụm, mất thêm khoảng 1 tiếng…"
                    value={priceReason} onChange={(e) => setPriceReason(e.target.value)} disabled={submitted}
                  />
                </Field>
              </div>
            )}

            <Field label="Lời nhắn ngắn" hint="Nói rõ kinh nghiệm liên quan và cách bạn xử lý — hoặc nêu câu hỏi nếu muốn hỏi thêm trước.">
              <Textarea rows={3} placeholder="Tôi làm điện nước 6 năm, có thể tới đúng giờ…" value={message} onChange={(e) => setMessage(e.target.value)} disabled={submitted} />
            </Field>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <Button
                size="lg" icon={submitted ? 'check' : 'send'}
                disabled={!canApply || bankMissing || submitting || inquiring || submitted || !priceProposalValid}
                title={bankMissing ? BANK_MISSING_HINT : undefined}
                onClick={() => void handleApply()}
              >
                {submitted ? 'Đã gửi ứng tuyển' : submitting ? 'Đang gửi…' : 'Gửi ứng tuyển'}
              </Button>
              <Button
                variant="secondary" size="lg" icon="message-square"
                disabled={!canApply || submitting || inquiring || submitted || message.trim().length === 0}
                title={!canApply ? 'Cần đủ điều kiện chứng chỉ như khi ứng tuyển mới hỏi thêm được' : message.trim().length === 0 ? 'Nhập câu hỏi trước khi gửi' : undefined}
                onClick={() => void handleInquire()}
              >
                {inquiring ? 'Đang gửi…' : 'Nhắn tin hỏi thêm'}
              </Button>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-5" style={{ position: 'sticky', top: 'var(--sp-5)' }}>
          <Card tone="money" padding="var(--sp-5)">
            {job.budgetAmount != null ? (
              <>
                <MoneyAmount value={job.budgetAmount} size="lg" tone="money" label="Ngân sách người đăng đưa ra" />
                <div style={{ marginTop: 'var(--sp-3)' }}>
                  <DataRow label="Phí nền tảng (8%)" value={`−${formatVnd(job.budgetAmount * PLATFORM_FEE_RATE)}`} numeric />
                  <DataRow label="Bạn nhận được" value={formatVnd(job.budgetAmount * (1 - PLATFORM_FEE_RATE))} numeric strong />
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>Ngân sách</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 'var(--fs-h3)', fontWeight: 'var(--fw-bold)', color: 'var(--amber-700)' }}>
                  <Icon name="handshake" size={20} />
                  Thoả thuận trực tiếp
                </span>
                <p style={{ margin: 0, marginTop: 'var(--sp-1)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                  Trao đổi giá phù hợp với người đăng khi ứng tuyển.
                </p>
              </div>
            )}
          </Card>

          <Alert tone="money" title="Tiền được giữ trước khi bạn bắt đầu">
            Khi người đăng chọn bạn, ngân sách chuyển sang trạng thái lưu trên hệ thống. Bạn thấy trạng thái đó ngay trong chi tiết công việc trước khi tới nơi làm.
          </Alert>

          <Card padding="var(--sp-5)" className="flex items-center gap-3">
            <PosterAvatarButton accountId={job.posterId} name={job.posterName ?? 'Người đăng'} src={job.posterAvatarUrl ?? undefined} size={44} />
            <div className="flex-1">
              <strong style={{ fontSize: 'var(--fs-body)' }}>{job.posterName ?? 'Người đăng việc'}</strong>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Người đăng việc</div>
            </div>
          </Card>
          <Button variant="secondary" block icon="user-search" onClick={() => setPosterDialogOpen(true)}>
            Xem hồ sơ người đăng
          </Button>
          {posterDialogOpen && <PosterProfileDialog posterId={job.posterId} onClose={() => setPosterDialogOpen(false)} />}
        </div>
      </div>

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

      {scheduleConflictDialog}
    </AppShell>
  )
}

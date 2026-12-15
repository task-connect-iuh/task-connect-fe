import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { CounterpartAvatarButton } from '../../../features/profile/CounterpartProfileDialog.tsx'
import { TaskerFitBar } from '../../../features/profile/TaskerFitBar.tsx'
import { useTaskerFits } from '../../../features/profile/useTaskerFits.ts'
import type { TaskerFit } from '../../../api/matching.ts'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Icon } from '@ds/components/core/Icon'
import { Radio } from '@ds/components/forms/Radio'
import { AppShell } from '../../../components/AppShell.tsx'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { useNotificationStore } from '../../../stores/useNotificationStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { ApiError } from '../../../api/client.ts'
import { checkCandidateSelectable, confirmApplication, getTask, getTaskApplicants, rejectApplication } from '../../../api/tasks.ts'
import { formatLead, isScheduleTooSoon, useTaskTimingParams } from '../../../features/tasks/taskTiming.ts'
import type {
  PaymentMethod, TaskApplicationEventResponse, TaskApplicationEventType, TaskApplicationResponse,
  TaskApplicationStatus, TaskResponse,
} from '../../../api/tasks.ts'
import type { NotificationType } from '../../../api/notifications.ts'
import { getSystemParameters } from '../../../api/systemParameters.ts'
import { formatVnd } from '../../../features/chat/chatFormat.ts'
import { PriceHistoryPanel } from '../../../features/chat/components/PriceHistoryPanel.tsx'
import { formatDateTime } from './MyTasksPage.tsx'

// Nhan/tone rieng cho khoi "khoi tao boi" - trung voi nhan da dung o InboxPage.tsx/MyTasksPage.tsx.
const INITIATED_BY_LABEL: Record<TaskApplicationResponse['initiatedBy'], string> = {
  TASKER: 'Tự ứng tuyển',
  POSTER: 'Bạn đã mời',
}

// Nhan/tone rieng cho TaskApplicationStatus goc nhin POSTER (khac APPLICATION_STATUS_LABEL o
// TaskerJobsPage.tsx dung xung "ban" cho Tasker - o day nguoi xem la Poster nen doi lai vai
// nhan cho dung goc nhin, vd INVITED/REJECTED). Theo yeu cau nguoi dung 2026-09-21: hien them 1
// badge trang thai canh badge "khoi tao boi" tren moi CandidateCard de phan biet ro PENDING/
// WITHDRAWN/REJECTED... - listApplicantsForOwner() da tra ve TAT CA trang thai tu truoc (khong
// loc rieng PENDING/INVITED), chi UI truoc gio khong hien thi phan biet duoc. Tone giu dung
// theo TaskerJobsPage.tsx (mau sac mang y nghia khach quan ve muc do "con hieu luc" cua trang
// thai, khong doi theo goc nhin nguoi xem).
// Export de TaskDetailPage.tsx dung lai cho khoi "Nguoi tung quan tam" (CANCELLED/REJECTED).
export const CANDIDATE_STATUS_LABEL: Record<TaskApplicationStatus, string> = {
  PENDING: 'Chờ xác nhận',
  ACCEPTED: 'Đã chọn',
  NEEDS_RECONFIRM: 'Cần ứng tuyển lại',
  REJECTED: 'Đã từ chối',
  INQUIRING: 'Đang hỏi thêm',
  INVITED: 'Đang chờ phản hồi',
  WITHDRAWN: 'Đã rút ứng tuyển',
  REJECTED_AUTO: 'Đã giao người khác',
  DECLINED: 'Đã từ chối lời mời',
  INVITE_EXPIRED: 'Lời mời đã hết hạn',
  // Them 2026-11-16 (hop nhat luong moi) - chinh Poster thu hoi loi moi, nen nhan noi ro "bạn"
  // de phan biet voi INVITE_EXPIRED (he thong tu quet het han) o ngay tren.
  INVITE_REVOKED: 'Bạn đã thu hồi lời mời',
  // Them cho UC07 (Poster huy/sua viec da dang).
  CANCELLED: 'Công việc đã huỷ',
  TIME_CHANGED_NEEDS_RECONFIRM: 'Chờ xác nhận lại thay đổi',
}
export const CANDIDATE_STATUS_TONE: Record<TaskApplicationStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  PENDING: 'info',
  ACCEPTED: 'success',
  NEEDS_RECONFIRM: 'warning',
  REJECTED: 'neutral',
  INQUIRING: 'info',
  INVITED: 'warning',
  WITHDRAWN: 'neutral',
  REJECTED_AUTO: 'neutral',
  DECLINED: 'danger',
  INVITE_EXPIRED: 'neutral',
  INVITE_REVOKED: 'neutral',
  CANCELLED: 'neutral',
  TIME_CHANGED_NEEDS_RECONFIRM: 'warning',
}

// 2 loai event "ben vung" (yeu cau nguoi dung 2026-10-06) - chi mat khi co event moi hon cua
// chinh don nay (vd 1 de xuat gia khac), KHAC voi CREATED/WITHDRAWN ("thoang qua", chi hien khi
// con isNewSinceLastView, mat han sau khi Poster roi va quay lai trang). Xem Javadoc
// TaskApplicationEventResponse.java.
const PERSISTENT_EVENT_TYPES = new Set<TaskApplicationEventType>(['TIME_RECONFIRMED', 'PRICE_PROPOSAL_ACCEPTED'])

// Cac loai push WebSocket (xem useAppShellSocket.ts) khien danh sach ung vien cua task nay thay
// doi trong luc Poster dang mo san trang nay - xem useEffect doc lastNotificationPush ben duoi
// (them 2026-10-17, audit toan bo "realtime khi dang mo chi tiet viec" theo yeu cau nguoi dung).
// Truoc dot nay chi co TASK_APPLICATION_CREATED duoc lam realtime du resolveTargetPath()
// (notificationDisplay.ts) da tro CA TASK_TIME_RECONFIRMED/TASK_APPLICATION_WITHDRAWN ve day tu
// 2026-10-17 som hon trong ngay - thieu 2 loai nay khien Poster phai F5 moi thay the ung vien cap
// nhat (vd Tasker vua xac nhan lai gio/vua rut ung tuyen).
// ESCROW_PAYMENT_EXPIRED them 2026-11-14: het han chuyen khoan giu tien thi booking bi huy, the ung
// vien doi tu "Cho ban thanh toan" ve trang thai chon duoc lai - khong refresh thi Poster ngoi tren
// trang nay se thay mai badge "Cho ban thanh toan" cua mot booking da chet.
const REALTIME_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_APPLICATION_CREATED', 'TASK_TIME_RECONFIRMED', 'TASK_APPLICATION_WITHDRAWN',
  'ESCROW_PAYMENT_EXPIRED',
  // Tasker vua tra loi loi moi cua chinh Poster (2026-11-16) - don doi INVITED -> PENDING/DECLINED.
  'TASK_INVITE_ACCEPTED', 'TASK_INVITE_DECLINED',
])

/** 1 dong noi dung cho banner thong bao tren the ung vien - xem deriveApplicantBanner(). */
function describeApplicantEvent(event: TaskApplicationEventResponse, taskerName: string | null): string {
  const name = taskerName ?? 'Tasker'
  switch (event.type) {
    case 'CREATED':
      return `Tự ứng tuyển lúc ${formatDateTime(event.occurredAt)} · Mới`
    case 'WITHDRAWN':
      // causedByTimeChange chi khac true khi rut tu TIME_CHANGED_NEEDS_RECONFIRM - ly do goi y
      // duy nhat BE co the suy ra chac chan, khong bia them ly do tu do nhap (xem Javadoc BE).
      return `Đã rút ứng tuyển lúc ${formatDateTime(event.occurredAt)}`
        + (event.causedByTimeChange ? ' · giờ mới không phù hợp' : '')
    case 'TIME_RECONFIRMED':
      return `${name} đã đồng ý tiếp tục ứng tuyển với giờ mới`
    case 'PRICE_PROPOSAL_ACCEPTED': {
      const amount = event.amount != null ? formatVnd(event.amount) : ''
      return event.actor === 'TASKER'
        ? `${name} đã đồng ý với đề xuất giá ${amount} của bạn`
        : `Bạn đã đồng ý với đề xuất giá ${amount} của ${name}`
    }
  }
}

/**
 * Suy ra banner thong bao dang hien tren 1 the ung vien tu lich su events[] (yeu cau nguoi dung
 * 2026-10-06, tham khao hinh mau "thong bao tren the ung vien"). Event GAN NHAT quyet dinh nhanh
 * nao: CREATED/WITHDRAWN ("thoang qua") thay the hoan toan nhung gi truoc do, chi hien khi con
 * isNewSinceLastView (mat han sau khi Poster roi va quay lai trang, hoac bi thay the boi 1 event
 * moi hon). TIME_RECONFIRMED/PRICE_PROPOSAL_ACCEPTED ("ben vung") gom toi da 2 dong (1 dong/loai,
 * neu ca 2 cung dang la lan gan nhat chua bi thay the cua loai do) thanh 1 banner duy nhat - dung
 * yeu cau "vua chap nhan gia de xuat va tiep tuc ung tuyen thi hien ca 2 trong cung 1 thong bao".
 */
function deriveApplicantBanner(
  events: TaskApplicationEventResponse[], taskerName: string | null,
): { lines: string[]; tone: 'info' | 'success' } | null {
  if (events.length === 0) return null
  const latest = events[events.length - 1]
  if (!PERSISTENT_EVENT_TYPES.has(latest.type)) {
    return latest.isNewSinceLastView ? { lines: [describeApplicantEvent(latest, taskerName)], tone: 'info' } : null
  }
  const latestByType = new Map<TaskApplicationEventType, TaskApplicationEventResponse>()
  for (let i = events.length - 1; i >= 0 && PERSISTENT_EVENT_TYPES.has(events[i].type); i--) {
    if (!latestByType.has(events[i].type)) latestByType.set(events[i].type, events[i])
  }
  const lines = [...latestByType.values()].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((event) => describeApplicantEvent(event, taskerName))
  return lines.length > 0 ? { lines, tone: 'success' } : null
}

// Cac trang thai don da roi khoi vong doi (khong con cho ai quyet dinh gi) - dung chung cho
// isCandidateEnded.
const ENDED_CANDIDATE_STATUSES: TaskApplicationStatus[] = [
  'WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'CANCELLED',
]

/**
 * Ung vien nay da roi khoi vong doi (da rut, bi tu choi, viec giao nguoi khac, het han/tu choi loi
 * moi, viec bi huy) va chua tung duoc chon - the cua ho KHONG hien thong bao/badge "cho ban quyet
 * dinh"/nut hanh dong nao nua (2026-10-27, yeu cau nguoi dung), du backend van tra pendingProposal*
 * cua de xuat cuoi cung con dang PROPOSED trong chat. Export de TaskDetailPage.tsx dung lai.
 */
export function isCandidateEnded(candidate: TaskApplicationResponse): boolean {
  return !candidate.hasBooking && ENDED_CANDIDATE_STATUSES.includes(candidate.status)
}

/**
 * Banner thong bao phia tren 1 the ung vien (yeu cau nguoi dung 2026-10-06) - rut ung tuyen, dong
 * y gio moi, dong y de xuat gia, ung vien moi. An han hoan toan (null) khi khong co gi dang hien
 * thi, xem Javadoc deriveApplicantBanner(). Export de TaskDetailPage.tsx dung lai.
 */
export function ApplicantNotificationBanner({ candidate }: { candidate: TaskApplicationResponse }) {
  // Ung vien da roi khoi vong doi (rut/bi tu choi/het han...) khong con thong bao nao de xu ly
  // (2026-10-27, yeu cau nguoi dung) - xem isCandidateEnded.
  if (isCandidateEnded(candidate)) return null
  const banner = deriveApplicantBanner(candidate.events, candidate.taskerName)
  if (!banner) return null
  return (
    <Alert tone={banner.tone}>
      {banner.lines.map((line, index) => <div key={index}>{line}</div>)}
    </Alert>
  )
}

/**
 * Muc do "can Poster chu y" cua 1 ung vien, dung de sap xep len dau danh sach (yeu cau nguoi
 * dung 2026-10-06, day len dau danh sach). Mo rong 2026-10-10 sau bao cao nguoi dung: truoc day
 * ham nay tra ve boolean, khien 1 de xuat gia MOI dang cho Poster quyet dinh ngay va 1 banner chi
 * mang tinh thong bao (vd "da dong y gia" tu lau, khong doi hoi hanh dong gi them) bi coi la
 * NGANG NHAU - 2 ung vien cung "true" thi sort (stable) giu nguyen thu tu goc tu backend
 * (khong theo thoi gian), nen ung vien co de xuat gia moi van co the nam duoi mot ung vien chi
 * co banner cu. Doi sang 3 muc, so cao hon xep truoc:
 *   2 = co 1 de xuat gia dang PROPOSED tu Tasker, Poster phai bam Dong y/Tu choi (pendingProposalAmount
 *       + pendingProposalProposedBy=TASKER - de xuat gia hien rieng qua Alert khac tren
 *       CandidateCard, xem Javadoc do) - can hanh dong ngay, uu tien cao nhat sau hasBooking.
 *   1 = co banner thong bao dang hien (xem deriveApplicantBanner) nhung KHONG co de xuat nao
 *       dang cho - chi mang tinh thong tin, khong doi hoi Poster quyet dinh gi ngay.
 *   0 = khong co gi dang can chu y.
 * Export de TaskDetailPage.tsx dung lai cho sortedApplicants.
 */
export function applicantAttentionTier(candidate: TaskApplicationResponse): number {
  if (isCandidateEnded(candidate)) return 0
  if (candidate.pendingProposalAmount != null && candidate.pendingProposalProposedBy === 'TASKER') {
    return 2
  }
  return deriveApplicantBanner(candidate.events, candidate.taskerName) != null ? 1 : 0
}

interface CandidateCardProps {
  candidate: TaskApplicationResponse
  // Do khop ky nang voi viec nay (backend tinh theo luat) - co thi hien thanh "N% khop ky nang", bam vao xem ly do/diem luu y.
  fit?: TaskerFit
  task: TaskResponse
  busy: boolean
  onConfirm: () => void
  onReject: () => void
  onViewHistory: () => void
  // Duyet thang de xuat gia cua Tasker / gui de xuat gia moi ngay tren card, khong dieu huong
  // qua chat (them 2026-10-11, yeu cau nguoi dung, tham khao PriceNegotiationPanel ben Tasker).
  // Ca 3 deu tuy chon - chi TaskDetailPage.tsx (trang Poster moi) truyen vao, TaskCandidatesPage.tsx
  // (legacy, khong con link toi tu dau) giu nguyen hanh vi cu (Alert thong bao + dieu huong chat).
  onAcceptProposal?: () => void
  onRejectProposal?: () => void
  onProposePrice?: () => void
  /**
   * Thu hoi loi moi dang cho Tasker tra loi (status INVITED) - CHI TaskDetailPage.tsx truyen,
   * cho khoi "Da moi". Co prop nay thi the hien nut "Thu hoi loi moi" thay cho "Tu choi" (BE
   * reject() bat buoc status=PENDING nen "Tu choi" voi don INVITED chi de bam vao an loi).
   */
  onRevokeInvite?: () => void
}

/**
 * "còn 2 giờ 15 phút" tu moc expiresAt BE tra ve - null khi khong co han hoac da qua han (nguoi
 * goi tu quyet dinh hien gi). KHONG tu tinh han tu so gio nao o FE: nguong invite_expiry_hours
 * nam trong admin.system_parameters, BE da quy ra expires_at tuyet doi roi.
 */
export function formatInviteRemaining(expiresAt: string | null): string | null {
  if (!expiresAt) return null
  const remainMinutes = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 60000)
  if (remainMinutes <= 0) return null
  const hours = Math.floor(remainMinutes / 60)
  const minutes = remainMinutes % 60
  if (hours === 0) return `còn ${minutes} phút`
  return minutes === 0 ? `còn ${hours} giờ` : `còn ${hours} giờ ${minutes} phút`
}

/**
 * The 1 ung vien trong man "Ung vien & chot gia" (Round F2) - bo cuc theo file thiet ke tham
 * khao. "Chon nguoi nay" mo (khong disabled) khi co feeBase (agreedPriceAmount da thuong luong
 * qua chat, HOAC ngan sach task.budgetAmount neu chua ai thuong luong gi - dung KHOP dieu kien
 * feeBase cua TaskApplicationService.confirm() o backend: proposedPrice cua don HOAC ngan sach
 * task, khong co ca hai thi backend tra MISSING_AGREED_PRICE) va khong co de xuat nao dang
 * PROPOSED (pendingProposalAmount == null, khop PRICE_PROPOSAL_PENDING - fallback ngan sach
 * KHONG bo qua 1 de xuat dang cho quyet dinh). Sua 2026-09-21: truoc day FE bat buoc phai co
 * agreedPriceAmount (tuc phai thuong luong qua chat) moi mo nut, du task da co san ngan sach -
 * chat voi nguoi dung, xac nhan mo rong dung fallback BE da co san thay vi bat them 1 buoc
 * "Tasker xac nhan ngan sach" moi (business rule chua tung co trong docs/dac ta). Khong tu doan
 * sai UI - backend van la nguon xac nhan cuoi cung, click van goi API that du UI co doan dung
 * hay khong.
 */
// Export de TaskDetailPage.tsx (trang "Chi tiet cong viec" moi, /viec-cua-toi/:taskId) dung lai
// nguyen the nay khi task.status === 'OPEN', tranh ve lai cung UI lan thu 2.
export function CandidateCard({
  candidate, fit, task, busy, onConfirm, onReject, onViewHistory, onAcceptProposal, onRejectProposal, onProposePrice,
  onRevokeInvite,
}: CandidateCardProps) {
  const navigate = useNavigate()
  const hasAgreedPrice = candidate.agreedPriceAmount != null
  const feeBase = candidate.agreedPriceAmount ?? task.budgetAmount
  // Yeu cau nguoi dung 2026-09-30: "Chon nguoi nay" bat buoc task phai co scheduledAt - khop
  // dung guard MISSING_SCHEDULED_AT moi them o TaskApplicationService.confirm() (BE).
  // Booking vua tao con PENDING_ESCROW (da bam "Chon nguoi nay", dang cho Poster thanh toan) -
  // hasBooking VAN la false luc nay THEO THIET KE (xem Javadoc BE isActiveBooking(), tranh Tasker
  // nhay thang sang "Dang thuc hien" truoc khi tra tien xong), nhung phia Poster can phan biet
  // rieng trang thai nay voi "chua chon ai" - neu khong se van hien nut "Chon nguoi nay" nhu chua
  // co gi xay ra, bam lai se an ngay loi ESCROW_PAYMENT_IN_PROGRESS tu BE vi da co 1 PENDING_ESCROW
  // cho task roi (bao cao nguoi dung: roi khoi trang thanh toan xong khong co duong quay lai).
  const isPendingEscrow = candidate.bookingStatus === 'PENDING_ESCROW'
  // Lan chon truoc da bi huy vi khong chuyen khoan kip han (escrowStatus FAILED, khac REFUNDED la
  // "da tra tien that roi moi huy"). CO Y KHONG dua vao canConfirm/isSelectableStatus: tu V113
  // (uq_booking_bookings_alive_application thay cho UNIQUE(application_id)) backend cho phep tao
  // booking MOI tren cung application, nen chon lai chinh ung vien nay la viec lam duoc that -
  // chi hien them 1 tag de Poster hieu vi sao lan truoc khong thanh, khong chan nut.
  const isEscrowExpired = candidate.bookingStatus === 'CANCELLED' && candidate.escrowStatus === 'FAILED'
  // 2026-11-13: gio hen da qua/cach hien tai chua toi task_min_lead_minutes -> chua chon duoc (khop BE confirm()/selectable).
  const { minLeadMinutes } = useTaskTimingParams()
  const scheduleTooSoon = isScheduleTooSoon(task.scheduledAt, minLeadMinutes)
  const canConfirm = feeBase != null && task.scheduledAt != null && !scheduleTooSoon && candidate.pendingProposalAmount == null
    && candidate.status === 'PENDING' && task.status === 'OPEN' && !candidate.hasBooking && !isPendingEscrow
  // Ung vien THANG cua UC11 "Chon nguoi nay" giu nguyen status=PENDING (khong chuyen ACCEPTED) -
  // hasBooking moi la tin hieu dung "da duoc chon", nen phai loai rieng khoi isSelectableStatus,
  // neu khong nut "Chon nguoi nay"/"Tu choi" van hien cho ung vien da duoc giao viec (bao cao
  // nguoi dung 2026-09-28). isPendingEscrow loai them (bao cao nguoi dung o tren).
  // SUA 2026-11-16 (hop nhat luong "Poster moi Tasker"): BO 'INVITED' khoi day. Loi moi chua
  // duoc Tasker tra loi thi khong chon ("Chon nguoi nay" doi hoi status=PENDING, xem canConfirm
  // ngay tren) va cung khong tu choi duoc (BE reject() bat buoc status=PENDING) - 2 nut do hien
  // ra chi de bam vao an loi. Hanh dong dung cua Poster luc nay la THU HOI loi moi, nam o khoi
  // "Da moi" rieng cua TaskDetailPage.tsx (revokeInvite).
  const isSelectableStatus = candidate.status === 'PENDING' && !candidate.hasBooking && !isPendingEscrow
  // Loi moi Poster da gui, Tasker chua tra loi (them 2026-11-16 cung dot hop nhat): card van ve
  // DU khoi thuong luong gia (Alert de xuat dang cho, nut "De xuat gia", "Lich su gia") vi gia
  // thuong luong duoc NGAY TU LUC con la loi moi - khong phai doi Tasker nhan loi moi moi mac ca
  // (yeu cau nguoi dung: "giong nhu role tasker thay vi chi hien thi o ben chat"). Rieng "Chon
  // nguoi nay" van hien nhung DISABLED cho den khi Tasker nhan loi moi (canConfirm doi
  // status=PENDING, khop guard APPLICATION_NOT_PENDING cua BE confirm()) - hien ra de Poster thay
  // truoc buoc ke tiep thay vi tuong la phai vao cho khac tim.
  const isOpenInvite = candidate.status === 'INVITED'
  const inviteRemaining = isOpenInvite ? formatInviteRemaining(candidate.expiresAt) : null
  // Cung nhom "da roi khoi vong doi" duoc lam toi hon o TaskerJobsPage.tsx (ApplicationRow) -
  // rut ung tuyen, bi Poster tu choi, hoac viec da giao cho Tasker khac (yeu cau nguoi dung).
  const isDimmed = candidate.status === 'WITHDRAWN' || candidate.status === 'REJECTED' || candidate.status === 'REJECTED_AUTO'
  // Da roi khoi vong doi (rut/tu choi/het han/viec bi huy) - khong hien badge "Chờ bạn quyết định",
  // Alert "Chờ bạn phản hồi" hay nut Dong y/Tu choi/De xuat gia nua (2026-10-27, yeu cau nguoi
  // dung), du backend van tra pendingProposal* cua de xuat cuoi con PROPOSED trong chat.
  const isEnded = isCandidateEnded(candidate)
  // De xuat gia dang cho thuc su (con hoat dong) - dung thay cho "pendingProposalAmount != null" o
  // moi cho hien thong bao/hanh dong ben duoi.
  const hasLivePendingProposal = candidate.pendingProposalAmount != null && !isEnded
  // WITHDRAWN va REJECTED_AUTO la 2 trang thai CASCADE - BE cuon ca PENDING lan INQUIRING/
  // INVITED ve chung 1 gia tri nay (isStillActiveForCascade() va Javadoc withdraw() trong
  // TaskApplicationService.java), nen khong con cach nao biet chac candidate nay tung "tu ung
  // tuyen" that hay chi "dang hoi them" - hien INITIATED_BY_LABEL luc do la doan bua (bao cao
  // nguoi dung 2026-09-28, cung loai loi da sua o badge InboxPage.tsx). rieng REJECTED CHAC
  // CHAN tu PENDING (reject() bat buoc status=PENDING, xem TaskApplicationService.reject()) nen
  // van an toan de hien.
  const initiatedByAmbiguous = candidate.status === 'WITHDRAWN' || candidate.status === 'REJECTED_AUTO'

  return (
    <Card
      tone={isDimmed ? 'sunken' : 'plain'}
      padding="var(--sp-5)"
      style={{ border: hasAgreedPrice ? 'var(--bw) solid var(--brand)' : undefined, display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}
    >
      <div className="flex gap-4 items-start">
        <CounterpartAvatarButton accountId={candidate.taskerId} viewerRole="POSTER" name={candidate.taskerName ?? 'Tasker'} src={candidate.taskerAvatarUrl ?? undefined} size={56} />
        <div className="flex-1" style={{ minWidth: 0 }}>
          <div className="flex items-center gap-2 flex-wrap">
            <strong style={{ fontSize: 'var(--fs-body-lg)' }}>{candidate.taskerName ?? 'Tasker'}</strong>
            {/* PENDING/INQUIRING la 2 trang thai "vua gui, chua ai quyet dinh gi" - 1 tag la du
                (Tu ung tuyen/Ban da moi cho PENDING, rieng INQUIRING doi han sang "Đang hỏi
                thêm" vi INITIATED_BY_LABEL "Tự ứng tuyển" ngu y da nop don, sai voi 1 nguoi moi
                hoi them, cung 1 loi nhu badge InboxPage.tsx da sua). "Chờ xác nhận" (CANDIDATE_
                STATUS_LABEL.PENDING) an di vi thua - chi con lai 1 tag cho 2 trang thai nay. Cac
                trang thai da co quyet dinh (duoc chon qua hasBooking, REJECTED, REJECTED_AUTO,
                WITHDRAWN...) van hien du 2 tag nhu cu (yeu cau nguoi dung 2026-09-28). */}
            {candidate.status === 'INQUIRING' ? (
              <Badge tone={CANDIDATE_STATUS_TONE.INQUIRING}>{CANDIDATE_STATUS_LABEL.INQUIRING}</Badge>
            ) : !initiatedByAmbiguous ? (
              <Badge tone={candidate.initiatedBy === 'POSTER' ? 'brand' : 'neutral'} icon={candidate.initiatedBy === 'POSTER' ? 'send' : undefined}>
                {INITIATED_BY_LABEL[candidate.initiatedBy]}
              </Badge>
            ) : null}
            {/* hasBooking rieng con duoc uu tien hien du 2 tag ke ca khi status con la PENDING -
                UC11 "Chon nguoi nay" GIU NGUYEN status=PENDING (khong chuyen ACCEPTED, xem
                Javadoc TaskApplicationService.confirm()), hasBooking moi la tin hieu "da duoc
                chon" that su. isPendingEscrow xen vao giua - da chon nhung chua tra tien xong. */}
            {isPendingEscrow ? (
              <Badge tone="warning" icon="clock">Chờ bạn thanh toán</Badge>
            ) : isEscrowExpired ? (
              <Badge tone="neutral" icon="clock">Lần trước chưa thanh toán kịp</Badge>
            ) : (candidate.hasBooking || (candidate.status !== 'PENDING' && candidate.status !== 'INQUIRING')) && (
              <Badge tone={candidate.hasBooking ? 'success' : CANDIDATE_STATUS_TONE[candidate.status]}>
                {candidate.hasBooking ? 'Đã chọn' : CANDIDATE_STATUS_LABEL[candidate.status]}
              </Badge>
            )}
          </div>
          {/* Gio ung tuyen/hoi them (yeu cau nguoi dung 2026-10-06) - createdAt la luc tao don
              (ung tuyen that su HOAC hoi them, tuy status luc tao, khong doi khi don chuyen
              trang thai sau do), nen nhan doi theo dung status hien tai de khong noi sai cho
              truong hop da hoi them roi moi ung tuyen that (apply-from-inquiry). */}
          <div className="flex items-center gap-1" style={{ marginTop: 4, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            <Icon name="clock" size={13} />
            {candidate.status === 'INQUIRING' ? 'Hỏi thêm lúc' : isOpenInvite ? 'Đã mời lúc' : 'Ứng tuyển lúc'} {formatDateTime(candidate.createdAt)}
          </div>
          {/* Han phan hoi chi co nghia khi loi moi con dang cho - het han thi tien trinh nen cua BE
              se doi status sang INVITE_EXPIRED, nhung trong khoang giua 2 lan quet, don van con
              INVITED voi expiresAt da qua: noi thang "Da qua han phan hoi" thay vi hien so am. */}
          {isOpenInvite && (
            <div className="flex items-center gap-1" style={{ marginTop: 4, fontSize: 'var(--fs-sm)', color: inviteRemaining ? 'var(--text-muted)' : 'var(--clay-500)' }}>
              <Icon name="hourglass" size={13} />
              {inviteRemaining ? `Hạn phản hồi ${inviteRemaining}` : 'Đã quá hạn phản hồi'}
            </div>
          )}
        </div>
        <div style={{ flex: '0 0 auto', textAlign: 'right' }}>
          {hasAgreedPrice ? (
            <>
              <span className="tc-label" style={{ display: 'block' }}>Giá đã đồng ý</span>
              <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)', lineHeight: 1.2 }}>
                {formatVnd(candidate.agreedPriceAmount!)}
              </span>
              <div style={{ marginTop: 4, display: 'flex', justifyContent: 'flex-end' }}>
                <Badge tone="success" icon="check">Cả hai đã đồng ý</Badge>
              </div>
            </>
          ) : candidate.pendingProposalAmount != null ? (
            <>
              <span className="tc-label" style={{ display: 'block' }}>
                {candidate.pendingProposalProposedBy === 'TASKER' ? 'Tasker đề xuất' : 'Bạn đã đề xuất'}
              </span>
              <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', lineHeight: 1.2 }}>
                {formatVnd(candidate.pendingProposalAmount)}
              </span>
              {!isEnded && (
                <div style={{ marginTop: 4, display: 'flex', justifyContent: 'flex-end' }}>
                  {candidate.pendingProposalProposedBy === 'TASKER' ? (
                    <Badge tone="warning" icon="clock">Chờ bạn quyết định</Badge>
                  ) : (
                    <Badge tone="info" icon="clock">Đang chờ Tasker phản hồi</Badge>
                  )}
                </div>
              )}
            </>
          ) : task.budgetAmount != null ? (
            <>
              <span className="tc-label" style={{ display: 'block' }}>Theo ngân sách đã đăng</span>
              <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)', lineHeight: 1.2 }}>
                {formatVnd(task.budgetAmount)}
              </span>
            </>
          ) : (
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có mức giá nào</span>
          )}
        </div>
      </div>

      {fit && <TaskerFitBar fit={fit} taskerName={candidate.taskerName ?? 'Tasker'} />}

      {candidate.message && (
        <p style={{ fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6, margin: 0 }}>{candidate.message}</p>
      )}

      {!hasAgreedPrice && candidate.pendingProposalAmount == null && task.budgetAmount == null && (
        <Alert tone="info" title="Chưa có mức giá nào được đề xuất">
          Nhắn tin để trao đổi mức giá — "Chọn người này" chỉ mở khi có một mức được cả hai bên đồng ý.
        </Alert>
      )}

      {/* De xuat gia dang cho - truoc 2026-10-01 chi hien Alert thong bao (hanh dong lam trong
          khung chat), sau do them lai nut Dong y/Tu choi NGAY TREN CARD (2026-10-11, yeu cau
          nguoi dung, tham khao PriceNegotiationPanel ben Tasker) khi co onAcceptProposal/
          onRejectProposal - chi TaskDetailPage.tsx (trang Poster) truyen vao, TaskCandidatesPage
          (legacy) khong truyen nen van giu nguyen hanh vi cu "vao Nhan tin". Tone warning (vang)
          rieng cho truong hop cho CHINH Poster phan hoi (Tasker de xuat) - phan biet muc do can
          hanh dong ngay (minh la nguoi can quyet dinh) voi truong hop chi dang cho doi phuong
          (Poster tu de xuat), tone do van giu info (yeu cau nguoi dung). Bo cuc 2 cot (yeu cau
          nguoi dung 2026-10-11, sua lai lan 2): cot trai la "Chờ bạn phản hồi"/noi dung van 2 dong
          rieng nhu cu, cot phai la 2 nut dat doi dien (can giua theo chieu doc voi ca khoi 2 dong
          do) - dung justify-content: space-between de day nut sang phai khi du cho, flex-wrap de
          nut roi xuong duoi khoi text khi khong con cho (thay vi gom chung 1 hang nhu lan sua
          truoc). Khong dung title/action rieng cua Alert (2 prop do luon render thanh khoi rieng,
          xem Alert.jsx) - mau fg tu lam theo dung bang TONES cua Alert.jsx (warning -> --amber-700,
          info -> --slate-500) vi khong sua duoc component DS (chi doc). */}
      {hasLivePendingProposal && candidate.pendingProposalAmount != null && (
        <Alert tone={candidate.pendingProposalProposedBy === 'TASKER' ? 'warning' : 'info'}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex flex-col gap-1">
              <strong style={{ color: candidate.pendingProposalProposedBy === 'TASKER' ? 'var(--amber-700)' : 'var(--slate-500)' }}>
                {candidate.pendingProposalProposedBy === 'TASKER' ? 'Chờ bạn phản hồi' : 'Đang chờ phản hồi'}
              </strong>
              <span>
                {candidate.pendingProposalProposedBy === 'TASKER'
                  ? `${candidate.taskerName ?? 'Tasker'} đã đề xuất ${formatVnd(candidate.pendingProposalAmount)}.${
                      onAcceptProposal && onRejectProposal ? '' : ' Vào "Nhắn tin" để đồng ý hoặc từ chối.'}`
                  : `Bạn đã đề xuất ${formatVnd(candidate.pendingProposalAmount)} đến ${candidate.taskerName ?? 'Tasker'} và đang chờ phản hồi.`}
              </span>
            </div>
            {candidate.pendingProposalProposedBy === 'TASKER' && onAcceptProposal && onRejectProposal && (
              <div className="flex gap-2">
                <Button size="sm" icon="check" disabled={busy} onClick={onAcceptProposal}>
                  Đồng ý {formatVnd(candidate.pendingProposalAmount)}
                </Button>
                <Button variant="secondary" size="sm" icon="x" disabled={busy} onClick={onRejectProposal}>Từ chối</Button>
              </div>
            )}
          </div>
        </Alert>
      )}

      {/* Tach lam 2 hang thay vi nhoi 5 phan tu vao 1 hang flex-wrap (button dai + ca cau
          ghi chu khien no vo xuong nhieu dong lech nhau, tung sua bang justify-content:
          space-between nhung khi "Từ chối" roi rieng 1 dong thi lai bi day ve trai vi dong
          do chi co 1 phan tu). Hang 1 = hanh dong chinh (Chon nguoi nay + ly do chua bam
          duoc, chi hien khi con dang cho quyet dinh). Hang 2 = hanh dong phu ben trai
          (Nhan tin, Lich su gia) va Tu choi dinh phai bang marginLeft:auto - auto-margin
          van day dung sang phai ke ca khi hang nay phai wrap, khac voi justify-content. */}
      <div className="flex flex-col gap-3" style={{ paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
        {/* Dang cho thanh toan (bao cao nguoi dung) - cho Poster 1 duong quay lai trang thanh
            toan sau khi roi di (dong tab, bam nham Ve viec nay...), thay vi ket o the ung vien
            voi nut "Chon nguoi nay" van hien nhung bam vao se bi BE tu choi ESCROW_PAYMENT_IN_PROGRESS. */}
        {isPendingEscrow && (
          <div className="flex gap-3 flex-wrap items-center">
            <Button
              icon="credit-card"
              onClick={() => navigate(`/viec-cua-toi/${task.id}/thanh-toan/${candidate.id}`)}
            >
              Tiếp tục thanh toán
            </Button>
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Bạn đã chọn {candidate.taskerName ?? 'Tasker'} này nhưng chưa thanh toán xong.
            </span>
          </div>
        )}
        {(isSelectableStatus || isOpenInvite) && (
          <div className="flex gap-3 flex-wrap items-center">
            <Button icon="user-round-check" disabled={!canConfirm || busy} onClick={onConfirm}>
              {busy ? 'Đang xử lý…' : 'Chọn người này'}
            </Button>
            {/* Soft-warn (2026-11-05, yeu cau nguoi dung): chua co gia nao duoc hai ben dong y (Tasker
                chua de xuat, hoac de xuat da bi tu choi) -> chon se chot theo ngan sach goc va Tasker
                khong phai xac nhan lai. Nhac ro ngay canh nut de Poster biet gia cuoi truoc khi bam. */}
            {canConfirm && !hasAgreedPrice && task.budgetAmount != null && (
              <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Giá chốt: {formatVnd(task.budgetAmount)} theo ngân sách đã đăng. Tasker không phải xác nhận lại giá này.
              </span>
            )}
            {!canConfirm && (
              <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {/* Loi moi chua duoc tra loi phai xet TRUOC cac ly do con lai: don INVITED thuong
                    cung chua co gia nao duoc hai ben dong y, neu de nhanh cuoi tra loi se noi sai
                    thanh "chua thoa thuan gia" trong khi viec can doi that su la Tasker nhan loi moi. */}
                {isOpenInvite
                  ? `${candidate.taskerName ?? 'Tasker'} chưa nhận lời mời — chọn được ngay sau khi họ nhận.`
                  : candidate.pendingProposalAmount != null
                    ? 'Đang có một đề xuất giá chờ xử lý.'
                    : task.scheduledAt == null
                      ? 'Công việc chưa có thời gian mong muốn — sửa công việc để thêm trước khi chọn.'
                      : scheduleTooSoon
                        ? `Giờ hẹn đã qua hoặc còn chưa tới ${formatLead(minLeadMinutes)} — sửa giờ hẹn của công việc rồi chọn người.`
                        : 'Chưa có mức nào được hai bên đồng ý.'}
              </span>
            )}
          </div>
        )}
        <div className="flex gap-3 flex-wrap items-center">
          <Button
            variant="secondary" icon="message-square"
            onClick={() => navigate(`/tin-nhan/${candidate.id}`, {
              state: { counterpartName: candidate.taskerName, counterpartAvatarUrl: candidate.taskerAvatarUrl },
            })}
          >
            Nhắn tin
          </Button>
          {/* Ghost + vien trung tinh: co khung de tach khoi chu thuong, nhung nhat hon "Nhan tin" (secondary teal) vi day chi la hanh dong tra cuu */}
          <Button variant="ghost" icon="history" onClick={onViewHistory} style={{ border: 'var(--bw) solid var(--border)' }}>
            Lịch sử giá
          </Button>
          {/* "De xuat gia" tu the ung vien/dang hoi them (yeu cau nguoi dung 2026-10-06) - mac
              dinh dieu huong sang khung chat va tu mo PriceProposalDialog o do (openProposalDialog
              qua navigate state, xem ChatContactHint o InboxPage.tsx), cung 1 hanh dong voi nut
              "Đề xuất giá" trong composer chat. Khi co onProposePrice (TaskDetailPage.tsx, trang
              Poster moi, them 2026-10-11 yeu cau nguoi dung) thi mo dialog NGAY TAI TRANG NAY thay
              vi dieu huong - khong doi API/nghiep vu, chi doi noi mo form. Chi hien khi KHONG co
              de xuat nao dang cho xu ly (pendingProposalAmount == null) va ung vien chua roi khoi
              vong doi (!isDimmed) - khop dieu kien disabled cua nut tuong duong trong InboxPage.tsx. */}
          {!isEnded && candidate.pendingProposalAmount == null && (
            <Button
              variant="secondary" icon="hand-coins"
              onClick={() => (onProposePrice ? onProposePrice() : navigate(`/tin-nhan/${candidate.id}`, {
                state: { counterpartName: candidate.taskerName, counterpartAvatarUrl: candidate.taskerAvatarUrl, openProposalDialog: true },
              }))}
            >
              Đề xuất giá
            </Button>
          )}
          {isSelectableStatus && (
            /* variant danger: vien + chu clay theo dung quy uoc "loi va tu choi" cua DS, dong bo voi nut Tu choi trong khung chat (InboxPage) */
            <Button variant="danger" icon="x" disabled={busy} onClick={onReject} style={{ marginLeft: 'auto' }}>Từ chối</Button>
          )}
          {/* Thay cho "Tu choi" o nhanh loi moi: BE reject() bat buoc status=PENDING nen "Tu choi"
              mot don INVITED chi an loi - hanh dong dung cua Poster luc nay la thu hoi loi moi
              (revokeInvite, khong chan moi lai nguoi nay sau do). */}
          {isOpenInvite && onRevokeInvite && (
            <Button variant="danger" icon="undo-2" disabled={busy} onClick={onRevokeInvite} style={{ marginLeft: 'auto' }}>
              Thu hồi lời mời
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

interface ConfirmDialogProps {
  taskerName: string | null
  feeBase: number
  onClose: () => void
  onConfirmed: (paymentMethod: PaymentMethod) => void
}

// Nhan/mo ta 2 phuong thuc thanh toan (quyet dinh nguoi dung 2026-10-02 - ten chua co san trong
// dac ta, tu dat theo dung noi dung nguoi dung mo ta, co the doi sau). So tien cu the cua tung
// phuong thuc tinh ngay trong dialog (feeBase cho FULL_ESCROW, feeBase x platformFeeRate cho
// FEE_ONLY_ESCROW) va cong khai ngay trong nhan - khong giau dieu kien sau "xem them"
// (.claude/rules/22-vietnamese-copy.md).

/**
 * Modal 2 buoc truoc khi xac nhan giao viec that (khong dao nguoc duoc - giu tien that qua
 * Payment, tao booking, dong kenh cac ung vien khac). Buoc 1 ("method"): Poster chon 1 trong 2
 * phuong thuc thanh toan (quyet dinh nguoi dung 2026-10-02). Buoc 2 ("confirm"): tom tat nhu cu,
 * kem nhac lai phuong thuc da chon. feeBase truyen tu ngoai vao (candidate.agreedPriceAmount neu
 * da thuong luong, else task.budgetAmount - xem Javadoc CandidateCard). Nhan taskerName rieng
 * (thay vi ca candidate) va duoc export de InboxPage.tsx (khung chat) tai su dung cho nut "Chon
 * nguoi nay" dat canh o nhap (2026-09-22) - cung 1 nghiep vu xac nhan giao viec, chi khac noi mo
 * dialog. onConfirmed nhan paymentMethod da chon (doi chu ky 2026-10-02) - caller tu goi
 * confirmApplication voi gia tri nay.
 */
export function ConfirmDialog({ taskerName, feeBase, onClose, onConfirmed }: ConfirmDialogProps) {
  useLockBodyScroll(true)
  const [step, setStep] = useState<'method' | 'confirm'>('method')
  const [method, setMethod] = useState<PaymentMethod>('FULL_ESCROW')
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)

  useEffect(() => {
    getSystemParameters().then((params) => setPlatformFeeRate(params.platformFeeRate)).catch(() => { /* giu null, an phan mo ta PA2 neu chua tai duoc */ })
  }, [])

  // feeOnlyAmount (quyet dinh nguoi dung 2026-10-15, doi luong FEE_ONLY_ESCROW thanh "tra tien
  // mat" that su) KHONG con la so tien giu NGAY luc giao viec nua - day la so Tasker se tu no lai
  // phi nen tang cho TaskConnect SAU KHI Poster "Xac nhan hoan tat" (xem ThanhToanTamGiuPage.tsx
  // khong con dung cho PA nay, thay bang man rieng Tasker tu tra sau). heldAmount = 0 cho PA nay
  // vi KHONG co gi duoc giu qua PayOS luc chon Tasker.
  const feeOnlyAmount = platformFeeRate != null ? Math.floor(feeBase * platformFeeRate) : null
  const directAmount = feeOnlyAmount != null ? feeBase - feeOnlyAmount : null
  const methodLabel = method === 'FULL_ESCROW' ? 'Giữ toàn bộ qua hệ thống' : 'Trả tiền mặt'
  const heldAmount = method === 'FULL_ESCROW' ? feeBase : 0

  return (
    <DialogViewport>
      <Dialog
        title={step === 'method' ? 'Chọn phương thức thanh toán' : `Giao việc cho ${taskerName ?? 'Tasker'}`}
        onClose={onClose}
        style={step === 'method' ? { maxWidth: 560 } : undefined}
      >
        {step === 'method' ? (
          <div className="flex flex-col gap-4">
            <div style={{ background: 'var(--money-tint)', border: 'var(--bw) solid var(--amber-300)', borderRadius: 'var(--r-md)', padding: 'var(--sp-4)', textAlign: 'center' }}>
              <span className="tc-label" style={{ display: 'block', color: 'var(--amber-700)' }}>Giá chốt cho công việc này</span>
              <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)' }}>
                {formatVnd(feeBase)}
              </span>
            </div>
            <div className="flex flex-col gap-3">
              <div style={{ border: `var(--bw) solid ${method === 'FULL_ESCROW' ? 'var(--brand)' : 'var(--border)'}`, borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
                <Radio
                  name="paymentMethod"
                  value="FULL_ESCROW"
                  checked={method === 'FULL_ESCROW'}
                  onChange={() => setMethod('FULL_ESCROW')}
                  label={`Giữ toàn bộ qua hệ thống — lưu ${formatVnd(feeBase)} trên hệ thống ngay`}
                  description="Hệ thống lưu toàn bộ số tiền khi giao việc, chỉ chuyển cho Tasker sau khi công việc hoàn tất."
                />
              </div>
              <div style={{ border: `var(--bw) solid ${method === 'FEE_ONLY_ESCROW' ? 'var(--brand)' : 'var(--border)'}`, borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
                <Radio
                  name="paymentMethod"
                  value="FEE_ONLY_ESCROW"
                  checked={method === 'FEE_ONLY_ESCROW'}
                  onChange={() => setMethod('FEE_ONLY_ESCROW')}
                  label="Trả tiền mặt — không giữ tiền qua hệ thống"
                  description={
                    directAmount != null && feeOnlyAmount != null
                      ? `Toàn bộ ${formatVnd(feeBase)} hai bên tự thanh toán trực tiếp bằng tiền mặt, hệ thống không giữ đồng nào. Sau khi bạn xác nhận hoàn tất, Tasker tự nộp phí nền tảng ${formatVnd(feeOnlyAmount)} cho TaskConnect trong vòng 3 ngày.`
                      : 'Hai bên tự thanh toán trực tiếp bằng tiền mặt, hệ thống không giữ đồng nào. Sau khi bạn xác nhận hoàn tất, Tasker tự nộp phí nền tảng cho TaskConnect trong vòng 3 ngày.'
                  }
                />
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={onClose}>Để sau</Button>
              <Button icon="arrow-right" onClick={() => setStep('confirm')}>Tiếp tục</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div style={{ background: 'var(--money-tint)', border: 'var(--bw) solid var(--amber-300)', borderRadius: 'var(--r-md)', padding: 'var(--sp-5)', textAlign: 'center' }}>
              <span className="tc-label" style={{ display: 'block', color: 'var(--amber-700)' }}>Giá chốt cho công việc này</span>
              <span className="tc-num" style={{ fontSize: 'var(--fs-amount-lg)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)', display: 'block', marginTop: 4 }}>
                {formatVnd(feeBase)}
              </span>
              <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--amber-700)', display: 'block', marginTop: 4 }}>
                {methodLabel}{heldAmount != null && heldAmount > 0 ? ` · lưu ngay ${formatVnd(heldAmount)} trên hệ thống` : ''}
              </span>
            </div>
            <Alert tone="info" title="Các ứng viên còn lại">
              Những người khác chuyển sang trạng thái cần ứng tuyển lại, và hội thoại của họ được đóng kèm một dòng ghi rõ lý do.
            </Alert>
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" icon="arrow-left" onClick={() => setStep('method')}>Quay lại</Button>
              <Button icon="check" onClick={() => onConfirmed(method)}>Giao việc với {formatVnd(feeBase)}</Button>
            </div>
          </div>
        )}
      </Dialog>
    </DialogViewport>
  )
}

/**
 * Man "Ung vien & chot gia" (Round F2) - Poster xem/so sanh gia cua tat ca ung vien 1 cong
 * viec cung luc, khac ApplicantsPanel (dialog nho trong MyTasksPage.tsx) o cho "Chon nguoi nay"
 * chi mo khi da co gia dong y that (khong phai chi can status PENDING). 2 noi cung ton tai song
 * song theo dung ke hoach Round F2/F3 - ApplicantsPanel se duoc thay hoan toan o Round F3.
 */
export function TaskCandidatesPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const navigate = useNavigate()
  // Tu 1 thong bao "vua ung tuyen" cu the (bao cao nguoi dung) - khi co, chi hien dung 1 the
  // ung vien do thay vi ca danh sach, tranh Poster phai do tim giua nhieu ung vien khac.
  const [searchParams] = useSearchParams()
  const focusApplicationId = searchParams.get('applicationId')
  const [task, setTask] = useState<TaskResponse | null>(null)
  const [candidates, setCandidates] = useState<TaskApplicationResponse[] | null>(null)
  const fits = useTaskerFits(taskId, candidates?.map((c) => c.taskerId))
  const [loadError, setLoadError] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<TaskApplicationResponse | null>(null)
  const [historyApplicationId, setHistoryApplicationId] = useState<string | null>(null)

  const refresh = () => {
    if (!taskId) return
    Promise.all([getTask(taskId), getTaskApplicants(taskId)])
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co ai ung tuyen); neu
      // khong guard, "candidates == null" o duoi se dung mai o trang thai "dang tai" (2026-12-01).
      .then(([taskResponse, applicants]) => { setTask(taskResponse); setCandidates(applicants ?? []) })
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách ứng viên.'))
  }

  useEffect(refresh, [taskId])

  // Co thay doi anh huong danh sach ung vien trong luc dang mo dung trang nay (WebSocket, xem
  // useAppShellSocket.ts) - tu lam moi, khong bat Poster phai F5 (quyet dinh nguoi dung "man hinh
  // dang mo tu cap nhat", xem docs/adr/ADR-005). Xem REALTIME_REFRESH_TYPES o dau file.
  const lastNotificationPush = useNotificationStore((state) => state.lastPush)
  useEffect(() => {
    if (lastNotificationPush && REALTIME_REFRESH_TYPES.has(lastNotificationPush.type) && lastNotificationPush.taskId === taskId) {
      refresh()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastNotificationPush])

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
    confirmApplication(taskId, applicationId, paymentMethod)
      .then((result) => {
        if (result.paymentMethod === 'FEE_ONLY_ESCROW') {
          // Luong "tra tien mat" (quyet dinh nguoi dung 2026-10-15) - booking da CONFIRMED thang,
          // KHONG co gi de thanh toan qua PayOS ngay luc nay (Tasker chi no phi nen tang SAU khi
          // nghiem thu xong) - dieu huong thang ve trang viec, KHONG qua ThanhToanTamGiuPage.tsx.
          useToastStore.getState().pushToast('success', 'Đã giao việc cho Tasker này.')
          navigate(`/viec-cua-toi/${taskId}`)
          return
        }
        // Booking vua tao con PENDING_ESCROW (tich hop PayOS that) - CHUA giu duoc tien, Poster
        // phai thanh toan qua checkoutUrl truoc khi lugt giao viec duoc xac nhan that su. Dieu
        // huong thang sang trang thanh toan thay vi chi toast "da chon" roi refresh (truoc day
        // bo qua checkoutUrl hoan toan, Poster khong biet can thanh toan - xem tasks.ts).
        navigate(`/viec-cua-toi/${taskId}/thanh-toan/${applicationId}`)
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Xác nhận thất bại, thử lại sau.'))
      .finally(() => setProcessingId(null))
  }

  const agreedCount = candidates?.filter((c) => c.agreedPriceAmount != null).length ?? 0

  // Ung vien da duoc giao viec (hasBooking) luon len dau danh sach - Poster de dang thay ngay
  // ai la nguoi da chon, thay vi phai tim giua cac ung vien khac (yeu cau nguoi dung). Ke tiep la
  // cac ung vien dang "can chu y", xep theo tung muc (yeu cau nguoi dung 2026-10-06, mo rong
  // 2026-10-10 - xem Javadoc applicantAttentionTier), tranh Poster phai cuon het danh sach moi
  // thay hoac bo lo 1 de xuat gia moi vi no dung sau 1 ung vien chi co banner thong tin.
  const sortedCandidates = useMemo(
    () => candidates == null ? null : [...candidates].sort((a, b) => {
      if (a.hasBooking !== b.hasBooking) return Number(b.hasBooking) - Number(a.hasBooking)
      return applicantAttentionTier(b) - applicantAttentionTier(a)
    }),
    [candidates],
  )

  // Chi loc khi ung vien do con ton tai trong danh sach (tranh man hinh trang neu id sai/da bi
  // xoa) - focusApplicationId van giu nguyen tren URL de nut "Xem tat ca ung vien" bo loc dung luc.
  const focusedCandidate = focusApplicationId
    ? sortedCandidates?.find((c) => c.id === focusApplicationId) ?? null
    : null
  const visibleCandidates = focusedCandidate ? [focusedCandidate] : sortedCandidates

  return (
    <AppShell
      navValue="jobs"
      title={task?.title ?? 'Ứng viên & chốt giá'}
      subtitle={task ? `${candidates?.length ?? 0} ứng viên · ${task.budgetAmount != null ? formatVnd(task.budgetAmount) : 'giá thoả thuận'}` : undefined}
      actions={<Button variant="secondary" icon="arrow-left" onClick={() => navigate('/viec-cua-toi')}>Về Việc của tôi</Button>}
    >
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div className="tc-cols-rail" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
        <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
          {candidates == null && !loadError && (
            <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
          )}
          {candidates != null && candidates.length === 0 && (
            <EmptyState icon="user-search" title="Chưa có ai ứng tuyển việc này" />
          )}
          {task && visibleCandidates?.map((candidate) => (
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
              />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-5" style={{ position: 'sticky', top: 'var(--sp-5)' }}>
          {task && (
            <Card padding="var(--sp-5)">
              <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>{task.title}</div>
              <DataRow label="Ngân sách ban đầu" value={task.budgetAmount != null ? formatVnd(task.budgetAmount) : 'Thoả thuận'} numeric />
              <DataRow label="Ứng viên" value={candidates?.length ?? 0} numeric />
              <DataRow label="Đã có giá đồng ý" value={agreedCount} numeric strong />
            </Card>
          )}
          <Alert tone="info" title="Chốt số tách khỏi giao việc">
            Số trong chat chỉ là lời nói. Giá chốt chỉ đổi khi một đề xuất được bấm Đồng ý trong hội thoại.
          </Alert>
        </div>
      </div>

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
    </AppShell>
  )
}

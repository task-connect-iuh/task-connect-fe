import { getApplicationChatStatus } from '../../api/chat.ts'
import { getMyApplications } from '../../api/tasks.ts'
import type { NotificationItemResponse, NotificationType } from '../../api/notifications.ts'
import type { Role } from '../../stores/useAuthStore.ts'

// Icon theo loai (UC17) - khong luu icon o BE, chi luu type (xem Javadoc NotificationType.java).
// Dung chung giua NotificationsPage.tsx (trang day du) va NotificationPanel.tsx (flyout o chuong)
// de 2 noi khong lech icon/dieu huong khi them loai thong bao moi.
export const TYPE_ICON: Record<NotificationType, string> = {
  TASK_APPLICATION_CREATED: 'user-plus',
  TASK_ASSIGNED: 'badge-check',
  EXTRA_COST_APPROVED: 'receipt',
  BOOKING_REPORTED_COMPLETED: 'clock',
  BOOKING_COMPLETED: 'clipboard-check',
  PAYMENT_RELEASED: 'wallet',
  REVIEW_INVITED: 'star',
  REVIEW_RECEIVED: 'star',
  TASK_CLOSED: 'archive',
  TASK_CANCELLED: 'x-circle',
  PRICE_PROPOSAL_CREATED: 'hand-coins',
  PRICE_PROPOSAL_ACCEPTED: 'thumbs-up',
  PRICE_PROPOSAL_REJECTED: 'thumbs-down',
  TASK_APPLICATION_WITHDRAWN: 'user-minus',
  TASK_TIME_CHANGED_NEEDS_RECONFIRM: 'calendar-clock',
  TASK_TIME_RECONFIRMED: 'calendar-check',
  TASK_APPLICATION_REJECTED: 'x-circle',
  TASK_APPLICATION_REJECTED_AUTO: 'users',
  TASK_REJECTED_BY_ADMIN: 'shield-x',
  TASK_APPLICATION_REJECTED_BY_ADMIN: 'shield-x',
  RESCHEDULE_PROPOSAL_CREATED: 'calendar-clock',
  RESCHEDULE_PROPOSAL_ACCEPTED: 'calendar-check',
  RESCHEDULE_PROPOSAL_REJECTED: 'calendar-x',
  BOOKING_CANCELLED_BY_POSTER: 'calendar-x',
  ESCROW_PAYMENT_EXPIRED: 'clock',
  // 5 loai cua luong "Poster moi Tasker nhan viec" (2026-11-16) - dung lai mail/thumbs cua cac
  // nhom san co de khong bia icon moi ngoai bo Lucide dang dung.
  TASK_INVITE_RECEIVED: 'mail',
  TASK_INVITE_ACCEPTED: 'user-check',
  TASK_INVITE_DECLINED: 'user-x',
  TASK_INVITE_EXPIRED: 'mail-x',
  TASK_INVITE_REVOKED: 'mail-x',
  RESCHEDULE_PROPOSAL_EXPIRED: 'calendar-x',
  BOOKING_TASKER_MOVING: 'navigation',
  BOOKING_TASKER_ARRIVED: 'map-pin',
  KYC_APPROVED: 'shield-check',
  KYC_REJECTED: 'shield-x',
  CERTIFICATION_APPROVED: 'badge-check',
  CERTIFICATION_REJECTED: 'x-circle',
  EXTRA_COST_SUBMITTED: 'receipt',
  EXTRA_COST_REJECTED: 'receipt',
  BOOKING_SCHEDULE_REMINDER: 'alarm-clock',
  TASK_OVERDUE: 'alarm-clock',
  TASK_OVERDUE_APPLICANT: 'alarm-clock',
  TASK_EXPIRED: 'clock',
  TASK_URGENT_NEW: 'zap',
  // 4 loai cua module Khieu nai (2026-11-17).
  COMPLAINT_FILED: 'alert-triangle',
  COMPLAINT_PROPOSAL_RECEIVED: 'handshake',
  COMPLAINT_PROPOSAL_REJECTED: 'thumbs-down',
  COMPLAINT_VERDICT_GIVEN: 'gavel',
  // 4 loai cua tinh nang "Tasker khong den dung gio hen" + "Tasker tu huy giua chung" (V152,
  // 2026-12-17): WARNING tai su dung icon nhac lich, VIOLATION_RECORDED tai dung icon khien
  // ("shield-x") giong KYC_REJECTED de nhan manh hau qua, 2 loai CANCELLED_* dung chung 'x-circle'
  // voi TASK_CANCELLED/TASK_APPLICATION_REJECTED.
  BOOKING_NO_SHOW_WARNING: 'alarm-clock',
  BOOKING_CANCELLED_NO_SHOW: 'x-circle',
  TASKER_VIOLATION_RECORDED: 'shield-x',
  BOOKING_CANCELLED_MID_JOB: 'x-circle',
}

// Moc tien do cua booking gui cho Poster, mo chi tiet viec thay vi khung chat. BOOKING_CANCELLED_NO_SHOW/
// BOOKING_CANCELLED_MID_JOB (V152, 2026-12-17) them vao day vi cung la tin bao ve booking cua chinh minh,
// gui cho Poster, va Poster xem chi tiet qua /viec-cua-toi/:taskId (khong can applicationId rieng - trang
// tu doc cancellationReason tu task/booking da huy).
const POSTER_BOOKING_TYPES = new Set<NotificationType>([
  'BOOKING_TASKER_MOVING', 'BOOKING_TASKER_ARRIVED', 'BOOKING_REPORTED_COMPLETED',
  'BOOKING_CANCELLED_NO_SHOW', 'BOOKING_CANCELLED_MID_JOB',
])

/**
 * Noi dieu huong khi bam vao 1 thong bao - theo dung type, dung route da co san trong App.tsx.
 * Cac loai REVIEW, BOOKING, PAYMENT_RELEASED, EXTRA_COST_APPROVED deu gan voi 1 application cu
 * the nen quay ve dung khung chat/PostAssignmentFlow cua application do (/tin-nhan/:applicationId)
 * - noi duy nhat ca Poster lan Tasker deu xem duoc chi tiet booking. TASK_APPLICATION_CREATED
 * quay ve danh sach ung vien cua task (Poster). TASK_CLOSED khong gan applicationId (co the anh
 * huong nhieu don) nen quay ve chi tiet task; TASK_CLOSED gui CA 2 ben (TaskClosedListener goi
 * notifyTaskClosed 2 lan, posterId roi taskerId) nen resolveNotificationTarget() tra cuu ben nhan
 * truoc (2026-10-31), ham nay chi la nhanh cua Poster.
 * TASK_CANCELLED (sua 2026-10-17, phat hien trong dot audit 2026-10-17) truoc do CUNG
 * mang loi tuong tu - notifyTaskCancelled() chi gui cho taskerId (xem NotificationFacadeImpl) nhung
 * route lai tro ve /viec-cua-toi/:taskId (Poster) - Tasker bam vao se bi RoleGuard chan. Da doi
 * sang nhanh /tim-viec/:taskId ben duoi + resolveTargetRole() ep 'tasker'.
 * TASK_TIME_CHANGED_NEEDS_RECONFIRM (yeu cau nguoi dung 2026-10-17) quay ve dung "giao dien chi
 * tiet viec" cua Tasker (/tim-viec/:taskId, TaskerJobDetailPage.tsx) thay vi khung chat - xem
 * Javadoc resolveTargetState() ve applicationId truyen kem qua state. TASK_TIME_RECONFIRMED
 * (yeu cau nguoi dung 2026-10-17) dung chung logic voi TASK_APPLICATION_CREATED - don da ve lai
 * PENDING sau khi Tasker xac nhan lai gio moi (xem TaskApplicationService.reconfirmAfterTimeChange()),
 * nen Poster can quay ve dung the ung vien do trong danh sach, khong phai khung chat.
 * TASK_APPLICATION_WITHDRAWN (yeu cau nguoi dung 2026-10-17) cung dung chung logic do -
 * TaskCandidatesPage.tsx da hien san the ung vien o trang thai WITHDRAWN (dimmed, xem
 * isDimmed) va loc dung the qua ?applicationId= giong CREATED/TIME_RECONFIRMED.
 * TASK_APPLICATION_REJECTED/TASK_APPLICATION_REJECTED_AUTO/TASK_APPLICATION_REJECTED_BY_ADMIN
 * (them 2026-10-17, yeu cau nguoi dung) luon gui cho Tasker, quay ve "giao dien chi tiet viec"
 * cua Tasker (/tim-viec/:taskId, TaskerJobDetailPage.tsx) - AppliedJobView da tu hien dung the
 * ket thuc phu hop qua endedCopy() (REJECTED/REJECTED_AUTO/taskStatus REJECTED), khong can
 * applicationId rieng. TASK_REJECTED_BY_ADMIN luon gui cho Poster, quay ve chi tiet task cua
 * Poster (/viec-cua-toi/:taskId) giong TASK_CANCELLED. TASK_ASSIGNED (them 2026-10-17, yeu cau
 * nguoi dung: "bam vao thong bao duoc chon hay viec da giao nguoi khac deu nhay sang chi tiet
 * viec") doi tu /tin-nhan/:applicationId sang CHUNG nhom nay - AppliedJobView tu phat hien
 * hasBooking=true va chuyen sang PostAssignmentFlow, khong can qua khung chat truoc nua.
 * ESCROW_PAYMENT_EXPIRED (them 2026-11-14) dung chung nhom voi TASK_APPLICATION_CREATED - luon gui
 * cho POSTER, va sau V113 Poster co the bam "Chon nguoi nay" lai chinh ung vien do, nen phai mo
 * dung the ung vien trong danh sach (?applicationId=) chu khong phai khung chat.
 * BOOKING_CANCELLED_BY_POSTER (them cung luc - loai nay da ton tai o BE tu lau nhung FE chua tung
 * khai bao) luon gui cho TASKER, dung chung nhom voi TASK_ASSIGNED: ve /tim-viec/:taskId de
 * AppliedJobView hien the ket thuc cua don do.
 * 5 loai TASK_INVITE_* (them 2026-11-16, hop nhat luong "Poster moi Tasker" ve module Task) chia
 * doi theo nguoi nhan: RECEIVED/EXPIRED/REVOKED gui cho TASKER nen ve /tim-viec/:taskId (nhom
 * TASK_ASSIGNED) de xem/tra loi dung don INVITED do; ACCEPTED/DECLINED gui cho POSTER nen ve
 * danh sach ung vien kem ?applicationId= (nhom TASK_APPLICATION_CREATED) - don vua chap nhan
 * loi moi la 1 ung vien PENDING Poster con phai bam "Chon nguoi nay", dung cho noi can mo.
 * 4 loai cua tinh nang "Tasker khong den dung gio hen" + "Tasker tu huy giua chung" (V152,
 * 2026-12-17): BOOKING_NO_SHOW_WARNING/TASKER_VIOLATION_RECORDED gui cho Tasker, dung chung
 * nhom TASK_ASSIGNED (/tim-viec/:taskId + applicationId qua state); BOOKING_CANCELLED_NO_SHOW/
 * BOOKING_CANCELLED_MID_JOB gui cho Poster, them vao POSTER_BOOKING_TYPES (/viec-cua-toi/:taskId).
 */
export function resolveTargetPath(item: NotificationItemResponse): string | null {
  // 4 loai COMPLAINT_* (2026-11-17) deu kem complaintId - route /khieu-nai/:complaintId allow ca
  // Poster lan Tasker (xem App.tsx) nen khong can ep vai tro rieng.
  if (
    item.type === 'COMPLAINT_FILED'
    || item.type === 'COMPLAINT_PROPOSAL_RECEIVED'
    || item.type === 'COMPLAINT_PROPOSAL_REJECTED'
    || item.type === 'COMPLAINT_VERDICT_GIVEN'
  ) {
    return item.complaintId ? `/khieu-nai/${item.complaintId}` : null
  }
  // 2026-10-28: KYC/chung chi - khong gan voi 1 khung chat nen khong roi xuong duong mac dinh
  // /tin-nhan/:applicationId, quay ve dung man hinh cua Tasker.
  if (item.type === 'KYC_APPROVED' || item.type === 'KYC_REJECTED') return '/xac-thuc-danh-tinh'
  if (item.type === 'CERTIFICATION_APPROVED' || item.type === 'CERTIFICATION_REJECTED') return '/ho-so-nang-luc'
  if (
    item.type === 'TASK_APPLICATION_CREATED'
    || item.type === 'TASK_TIME_RECONFIRMED'
    || item.type === 'TASK_APPLICATION_WITHDRAWN'
    || item.type === 'ESCROW_PAYMENT_EXPIRED'
    || item.type === 'TASK_INVITE_ACCEPTED'
    || item.type === 'TASK_INVITE_DECLINED'
  ) {
    if (!item.taskId) return null
    // Mo dung 1 the ung vien vua ung tuyen/xac nhan lai (bao cao nguoi dung) thay vi ca danh
    // sach - applicationId truyen qua query de TaskCandidatesPage loc rieng, khong doi route/API.
    return item.applicationId
      ? `/viec-cua-toi/${item.taskId}/ung-vien?applicationId=${item.applicationId}`
      : `/viec-cua-toi/${item.taskId}/ung-vien`
  }
  // TASK_OVERDUE (2026-11-13): Poster nhan nhac "viec da qua gio hen" -> mo chi tiet viec de doi gio/huy.
  if (item.type === 'TASK_CLOSED' || item.type === 'TASK_REJECTED_BY_ADMIN' || item.type === 'TASK_OVERDUE') {
    return item.taskId ? `/viec-cua-toi/${item.taskId}` : null
  }
  // 2026-10-31 (yeu cau nguoi dung): moc tien do booking mo chi tiet viec thay vi khung chat.
  if (item.taskId && POSTER_BOOKING_TYPES.has(item.type)) return `/viec-cua-toi/${item.taskId}`
  if (item.taskId && item.type === 'BOOKING_COMPLETED') return `/tim-viec/${item.taskId}`
  if (
    item.type === 'TASK_TIME_CHANGED_NEEDS_RECONFIRM'
    || item.type === 'TASK_APPLICATION_REJECTED'
    || item.type === 'TASK_APPLICATION_REJECTED_AUTO'
    || item.type === 'TASK_APPLICATION_REJECTED_BY_ADMIN'
    || item.type === 'TASK_ASSIGNED'
    || item.type === 'TASK_CANCELLED'
    || item.type === 'BOOKING_CANCELLED_BY_POSTER'
    || item.type === 'TASK_INVITE_RECEIVED'
    || item.type === 'TASK_INVITE_EXPIRED'
    || item.type === 'TASK_INVITE_REVOKED'
    || item.type === 'TASK_OVERDUE_APPLICANT'
    || item.type === 'TASK_URGENT_NEW'
    // BOOKING_NO_SHOW_WARNING/TASKER_VIOLATION_RECORDED (V152, 2026-12-17) luon gui cho Tasker.
    || item.type === 'BOOKING_NO_SHOW_WARNING'
    || item.type === 'TASKER_VIOLATION_RECORDED'
  ) {
    return item.taskId ? `/tim-viec/${item.taskId}` : null
  }
  return item.applicationId ? `/tin-nhan/${item.applicationId}` : null
}

/**
 * Vai tro bat buoc phai dang "xem nhu" de resolveTargetPath() dieu huong duoc - null nghia la
 * route khong gioi han vai tro (RoleGuard allow ca 2) nen khong can lam gi them. Chi
 * TASK_TIME_CHANGED_NEEDS_RECONFIRM can ep ve 'tasker': thong bao nay luon gui cho Tasker (xem
 * NotificationFacadeImpl.notifyTaskTimeChangedNeedsReconfirm()) nhung nguoi dung co the dang xem
 * giao dien o vai tro Poster (dual-role) luc bam vao - neu khong doi activeRole truoc, RoleGuard
 * cua /tim-viec/:taskId (allow=['tasker']) se bat ve /dang-nhap (loi nguoi dung bao 2026-10-17:
 * bam thong bao "vua doi thoi gian mong muon" tu giao dien Poster khong trỏ sang duoc viec).
 * Mo rong cung ngay: TASK_APPLICATION_REJECTED/TASK_APPLICATION_REJECTED_AUTO/
 * TASK_APPLICATION_REJECTED_BY_ADMIN/TASK_ASSIGNED/TASK_CANCELLED cung luon gui cho Tasker (ep
 * 'tasker') - TASK_REJECTED_BY_ADMIN nguoc lai luon gui cho Poster, /viec-cua-toi/:taskId chi
 * allow=['poster'] nen ep 'poster' cung ly do. Mo rong 2026-11-14:
 * BOOKING_CANCELLED_BY_POSTER ep 'tasker', ESCROW_PAYMENT_EXPIRED ep 'poster' (route
 * /viec-cua-toi/:taskId/ung-vien chi allow=['poster']).
 */
export function resolveTargetRole(item: NotificationItemResponse): Role | null {
  // 2026-11-04: BE ghi san vai tro nguoi nhan (recipientRole, V100) - uu tien dung, cac nhanh ben duoi
  // chi con la duong du phong cho dong khong xac dinh duoc vai tro.
  const recorded = roleFromRecipient(item)
  if (recorded) return recorded
  // 2026-10-28: KYC/chung chi nhan duoc luon gui cho Tasker.
  if (
    item.type === 'KYC_APPROVED'
    || item.type === 'KYC_REJECTED'
    || item.type === 'CERTIFICATION_APPROVED'
    || item.type === 'CERTIFICATION_REJECTED'
  ) return 'tasker'
  if (
    item.type === 'TASK_TIME_CHANGED_NEEDS_RECONFIRM'
    || item.type === 'TASK_APPLICATION_REJECTED'
    || item.type === 'TASK_APPLICATION_REJECTED_AUTO'
    || item.type === 'TASK_APPLICATION_REJECTED_BY_ADMIN'
    || item.type === 'TASK_ASSIGNED'
    || item.type === 'TASK_CANCELLED'
    || item.type === 'BOOKING_CANCELLED_BY_POSTER'
    || item.type === 'TASK_INVITE_RECEIVED'
    || item.type === 'TASK_INVITE_EXPIRED'
    || item.type === 'TASK_INVITE_REVOKED'
    || item.type === 'TASK_OVERDUE_APPLICANT'
    || item.type === 'TASK_URGENT_NEW'
    || item.type === 'BOOKING_COMPLETED'
    || item.type === 'EXTRA_COST_APPROVED'
    || item.type === 'EXTRA_COST_REJECTED'
    || item.type === 'PAYMENT_RELEASED'
    || item.type === 'BOOKING_NO_SHOW_WARNING'
    || item.type === 'TASKER_VIOLATION_RECORDED'
  ) return 'tasker'
  if (
    item.type === 'TASK_REJECTED_BY_ADMIN'
    || item.type === 'ESCROW_PAYMENT_EXPIRED'
    || item.type === 'TASK_INVITE_ACCEPTED'
    || item.type === 'TASK_INVITE_DECLINED'
  ) return 'poster'
  // 2026-11-04 (loi nguoi dung bao: dang o vai tro Tasker bam thong bao cua Poster khong mo duoc):
  // TASK_APPLICATION_CREATED/TASK_TIME_RECONFIRMED/TASK_APPLICATION_WITHDRAWN dieu huong toi
  // /viec-cua-toi/:taskId/ung-vien (chi allow=['poster']) nhung truoc day roi xuong null -> khong doi
  // activeRole -> RoleGuard bat ve /dang-nhap. Chieu Poster -> Tasker khong bi vi moi loai cua Tasker
  // da duoc ep 'tasker' o tren.
  if (
    item.type === 'TASK_OVERDUE'
    || item.type === 'TASK_APPLICATION_CREATED'
    || item.type === 'TASK_TIME_RECONFIRMED'
    || item.type === 'TASK_APPLICATION_WITHDRAWN'
    || item.type === 'EXTRA_COST_SUBMITTED'
    || POSTER_BOOKING_TYPES.has(item.type)
  ) return 'poster'
  return null
}

/** Doi recipientRole cua BE ('POSTER'/'TASKER') sang Role cua FE, null neu dong khong co vai tro. */
export function roleFromRecipient(item: NotificationItemResponse): Role | null {
  if (item.recipientRole === 'POSTER') return 'poster'
  if (item.recipientRole === 'TASKER') return 'tasker'
  return null
}

/**
 * State dinh kem khi navigate() toi resolveTargetPath() - tach rieng khoi path vi 2 noi goi
 * (NotificationsPage.tsx, NotificationPanel.tsx) deu can giong het nhau, tranh lech logic.
 * Mac dinh { scrollToMessageId } cho InboxPage.tsx cuon toi dung card chat (xem ChatContactHint).
 * TASK_TIME_CHANGED_NEEDS_RECONFIRM lai can { applicationId } - TaskerJobDetailPage.tsx doc dung
 * key nay (xem viewApplicationId) de biet hien dung don nao thay vi don moi nhat cua task.
 * Mo rong 2026-10-17 (sua loi nguoi dung bao "bam thong bao viec da giao nguoi khac ra man hinh
 * Khong tim thay viec nay"): TASK_APPLICATION_REJECTED/TASK_APPLICATION_REJECTED_AUTO/
 * TASK_APPLICATION_REJECTED_BY_ADMIN/TASK_ASSIGNED CUNG phai truyen { applicationId } - thieu
 * key nay thi refreshMyApp() (TaskerJobDetailPage.tsx) roi vao nhanh "lay don MOI NHAT cua task"
 * (khong co viewApplicationId), nhanh do LOAI TRU don dang REJECTED_AUTO qua
 * NON_BLOCKING_APPLICATION_STATUSES (dung de cho "ung tuyen lai", khong phai de an the ket thuc)
 * -> myApp = null -> trang roi xuong nhanh form ung tuyen, goi getFeedTask() cho 1 task da
 * ASSIGNED (khong con OPEN) -> 404 -> "Khong tim thay viec nay". Truyen thang applicationId buoc
 * trang tim DUNG don do bang .find(), bo qua hoan toan buoc loc trang thai nay.
 * BOOKING_CANCELLED_BY_POSTER (them 2026-11-14) can { applicationId } cung ly do do - sau khi
 * booking bi huy, don cua Tasker khong con la don "dang active moi nhat" cua task nua.
 * ESCROW_PAYMENT_EXPIRED KHONG can key nay: no di duong ?applicationId= tren query string
 * (/viec-cua-toi/:taskId/ung-vien), xem resolveTargetPath().
 * TASK_INVITE_RECEIVED/EXPIRED/REVOKED (them 2026-11-16) can { applicationId } cung ly do nhu
 * nhom tren: don INVITED/INVITE_EXPIRED/INVITE_REVOKED khong phai don "dang active moi nhat" cua
 * task nen phai chi dinh dung don. ACCEPTED/DECLINED di query string giong ESCROW_PAYMENT_EXPIRED.
 */
export function resolveTargetState(item: NotificationItemResponse): Record<string, unknown> {
  if (
    item.type === 'TASK_TIME_CHANGED_NEEDS_RECONFIRM'
    || item.type === 'TASK_APPLICATION_REJECTED'
    || item.type === 'TASK_APPLICATION_REJECTED_AUTO'
    || item.type === 'TASK_APPLICATION_REJECTED_BY_ADMIN'
    || item.type === 'TASK_ASSIGNED'
    || item.type === 'BOOKING_CANCELLED_BY_POSTER'
    || item.type === 'TASK_INVITE_RECEIVED'
    || item.type === 'TASK_INVITE_EXPIRED'
    || item.type === 'TASK_INVITE_REVOKED'
    || item.type === 'BOOKING_COMPLETED'
    // BOOKING_NO_SHOW_WARNING/TASKER_VIOLATION_RECORDED (V152, 2026-12-17) cung ly do nhu
    // BOOKING_CANCELLED_BY_POSTER: don booking lien quan co the khong con la "dang active moi nhat".
    || item.type === 'BOOKING_NO_SHOW_WARNING'
    || item.type === 'TASKER_VIOLATION_RECORDED'
  ) {
    return { applicationId: item.applicationId }
  }
  return { scrollToMessageId: item.chatMessageId }
}

// Nguoi nhan co the la Poster hoac Tasker nen phai hoi vai tro qua chat status. REVIEW_RECEIVED khong
// kem taskId (xem NotificationFacadeImpl.notifyReviewReceived) nen taskId cung lay tu day.
// BOOKING_SCHEDULE_REMINDER (2026-11-04) gui ca 2 ben, mo chi tiet viec cua dung ben nhan.
const ROLE_LOOKUP_TYPES = new Set<NotificationType>([
  'RESCHEDULE_PROPOSAL_CREATED', 'RESCHEDULE_PROPOSAL_ACCEPTED', 'RESCHEDULE_PROPOSAL_REJECTED', 'RESCHEDULE_PROPOSAL_EXPIRED',
  'REVIEW_INVITED', 'REVIEW_RECEIVED', 'BOOKING_SCHEDULE_REMINDER',
])

/**
 * Noi + vai tro can dieu huong toi khi bam 1 thong bao - boc 3 ham thuan tren (resolveTargetPath/
 * resolveTargetRole/resolveTargetState) cho da so loai, CONG THEM 1 ngoai le can goi API truoc:
 * RESCHEDULE_PROPOSAL_* (them 2026-10-18, yeu cau nguoi dung: "bam vao thong bao nay thi tro sang
 * giao dien chi tiet viec"). Khac TASK_TIME_CHANGED_NEEDS_RECONFIRM/TASK_ASSIGNED/... (nguoi nhan
 * CO DINH 1 vai tro theo tung type, xem Javadoc resolveTargetRole()), nguoi nhan cua
 * RESCHEDULE_PROPOSAL_* co the la Poster HOAC Tasker tuy ai la "ben con lai" trong giao dich -
 * khong suy ra tinh (static) tu NotificationType duoc. Dung lai endpoint da co san GET
 * .../chat/applications/{id}/status (ChatApplicationStatusResponse.viewerRole, von de InboxPage.tsx
 * biet vai tro cua nguoi dang goi) thay vi them cot DB moi chi de luu san vai tro nguoi nhan. Loi
 * (vd application khong con truy cap duoc) hoac thieu taskId/applicationId -> rot xuong duong mac
 * dinh (khung chat) nhu cac loai khac, khong chan dieu huong.
 */
export async function resolveNotificationTarget(
  item: NotificationItemResponse,
): Promise<{ path: string; state: Record<string, unknown>; role: Role | null } | null> {
  const recorded = roleFromRecipient(item)
  // 2026-11-04: da biet vai tro tu BE (recipientRole) va co du taskId thi dieu huong thang, khong goi API.
  if (ROLE_LOOKUP_TYPES.has(item.type) && recorded && item.taskId) {
    const path = recorded === 'poster' ? `/viec-cua-toi/${item.taskId}` : `/tim-viec/${item.taskId}`
    return { path, state: recorded === 'tasker' ? { applicationId: item.applicationId } : {}, role: recorded }
  }
  if (item.type === 'TASK_CLOSED' && item.taskId && recorded === 'poster') {
    return { path: `/viec-cua-toi/${item.taskId}`, state: {}, role: 'poster' }
  }
  if (ROLE_LOOKUP_TYPES.has(item.type) && item.applicationId) {
    try {
      const status = await getApplicationChatStatus(item.applicationId)
      const role: Role = status.viewerRole === 'POSTER' ? 'poster' : 'tasker'
      const taskId = item.taskId ?? status.taskId
      const path = role === 'poster' ? `/viec-cua-toi/${taskId}` : `/tim-viec/${taskId}`
      // Ben Tasker can { applicationId } de TaskerJobDetailPage.tsx chon dung don (xem Javadoc
      // resolveTargetState() o tren) - ben Poster khong can, trang tu doc task.winningApplicationId.
      return { path, state: role === 'tasker' ? { applicationId: item.applicationId } : {}, role }
    } catch {
      // Rot xuong duong mac dinh ben duoi.
    }
  }
  // TASK_CLOSED gui cho CA 2 ben va khong kem applicationId: co don cua minh cho task nay thi nguoi nhan la
  // Tasker, khong co (hoac tai khoan khong co vai tro Tasker nen API tu choi) thi la Poster cua task.
  if (item.type === 'TASK_CLOSED' && item.taskId) {
    try {
      const apps = (await getMyApplications()).filter((a) => a.taskId === item.taskId)
      const mine = apps.find((a) => a.hasBooking) ?? apps[0]
      if (mine) return { path: `/tim-viec/${item.taskId}`, state: { applicationId: mine.applicationId }, role: 'tasker' }
    } catch {
      // Khong tra cuu duoc - coi la Poster o dong duoi.
    }
    if (recorded === 'tasker') return { path: `/tim-viec/${item.taskId}`, state: {}, role: 'tasker' }
    return { path: `/viec-cua-toi/${item.taskId}`, state: {}, role: 'poster' }
  }
  // TASK_EXPIRED (2026-11-13) gui CA 2 ben nhung khong kem applicationId: dung vai tro BE da ghi san
  // (recipientRole) de mo dung chi tiet viec cua Poster hoac cua Tasker (don cua Tasker luc nay la CANCELLED).
  if (item.type === 'TASK_EXPIRED' && item.taskId && recorded) {
    return recorded === 'poster'
      ? { path: `/viec-cua-toi/${item.taskId}`, state: {}, role: 'poster' }
      : { path: `/tim-viec/${item.taskId}`, state: {}, role: 'tasker' }
  }
  const path = resolveTargetPath(item)
  if (!path) return null
  return { path, state: resolveTargetState(item), role: resolveTargetRole(item) }
}

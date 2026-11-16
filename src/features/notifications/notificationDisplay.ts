import { getApplicationChatStatus } from '../../api/chat.ts'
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
}

/**
 * Noi dieu huong khi bam vao 1 thong bao - theo dung type, dung route da co san trong App.tsx.
 * Cac loai REVIEW, BOOKING, PAYMENT_RELEASED, EXTRA_COST_APPROVED deu gan voi 1 application cu
 * the nen quay ve dung khung chat/PostAssignmentFlow cua application do (/tin-nhan/:applicationId)
 * - noi duy nhat ca Poster lan Tasker deu xem duoc chi tiet booking. TASK_APPLICATION_CREATED
 * quay ve danh sach ung vien cua task (Poster). TASK_CLOSED khong gan applicationId (co the anh
 * huong nhieu don) nen quay ve chi tiet task - van de 2 route /viec-cua-toi/:taskId (chi
 * allow=['poster']) trong khi TASK_CLOSED thuc te gui CA 2 ben (TaskClosedListener goi
 * notifyTaskClosed 2 lan, posterId roi taskerId) la han che da co TRUOC dot sua 2026-10-17 nay,
 * CHUA sua (Tasker bam thong bao nay van bi RoleGuard chan - ghi lai de biet, ngoai pham vi yeu
 * cau lan nay). TASK_CANCELLED (sua 2026-10-17, cung phat hien trong dot audit nay) truoc do CUNG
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
 */
export function resolveTargetPath(item: NotificationItemResponse): string | null {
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
  if (item.type === 'TASK_CLOSED' || item.type === 'TASK_REJECTED_BY_ADMIN') {
    return item.taskId ? `/viec-cua-toi/${item.taskId}` : null
  }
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
  ) return 'tasker'
  if (
    item.type === 'TASK_REJECTED_BY_ADMIN'
    || item.type === 'ESCROW_PAYMENT_EXPIRED'
    || item.type === 'TASK_INVITE_ACCEPTED'
    || item.type === 'TASK_INVITE_DECLINED'
  ) return 'poster'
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
  ) {
    return { applicationId: item.applicationId }
  }
  return { scrollToMessageId: item.chatMessageId }
}

const RESCHEDULE_PROPOSAL_TYPES = new Set<NotificationType>([
  'RESCHEDULE_PROPOSAL_CREATED', 'RESCHEDULE_PROPOSAL_ACCEPTED', 'RESCHEDULE_PROPOSAL_REJECTED',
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
  if (RESCHEDULE_PROPOSAL_TYPES.has(item.type) && item.taskId && item.applicationId) {
    try {
      const status = await getApplicationChatStatus(item.applicationId)
      const role: Role = status.viewerRole === 'POSTER' ? 'poster' : 'tasker'
      const path = role === 'poster' ? `/viec-cua-toi/${item.taskId}` : `/tim-viec/${item.taskId}`
      // Ben Tasker can { applicationId } de TaskerJobDetailPage.tsx chon dung don (xem Javadoc
      // resolveTargetState() o tren) - ben Poster khong can, trang tu doc task.winningApplicationId.
      return { path, state: role === 'tasker' ? { applicationId: item.applicationId } : {}, role }
    } catch {
      // Rot xuong duong mac dinh ben duoi.
    }
  }
  const path = resolveTargetPath(item)
  if (!path) return null
  return { path, state: resolveTargetState(item), role: resolveTargetRole(item) }
}

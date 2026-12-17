import { apiFetch } from './client.ts'

// Khop dung vn.taskconnect.notification.api.NotificationType (UC17) - FE tu anh xa sang icon,
// khong nhan icon tu BE.
export type NotificationType =
  | 'TASK_APPLICATION_CREATED' | 'TASK_ASSIGNED' | 'EXTRA_COST_APPROVED' | 'BOOKING_REPORTED_COMPLETED'
  | 'BOOKING_COMPLETED' | 'PAYMENT_RELEASED' | 'REVIEW_INVITED' | 'REVIEW_RECEIVED' | 'TASK_CLOSED'
  | 'TASK_CANCELLED' | 'PRICE_PROPOSAL_CREATED' | 'PRICE_PROPOSAL_ACCEPTED' | 'PRICE_PROPOSAL_REJECTED'
  | 'TASK_APPLICATION_WITHDRAWN' | 'TASK_TIME_CHANGED_NEEDS_RECONFIRM' | 'TASK_TIME_RECONFIRMED'
  | 'TASK_APPLICATION_REJECTED' | 'TASK_APPLICATION_REJECTED_AUTO' | 'TASK_REJECTED_BY_ADMIN'
  | 'TASK_APPLICATION_REJECTED_BY_ADMIN'
  | 'RESCHEDULE_PROPOSAL_CREATED' | 'RESCHEDULE_PROPOSAL_ACCEPTED' | 'RESCHEDULE_PROPOSAL_REJECTED' | 'RESCHEDULE_PROPOSAL_EXPIRED'
  // BOOKING_CANCELLED_BY_POSTER da co o BE tu lau nhung FE chua tung khai bao (TYPE_ICON[type] ra
  // undefined -> Icon khong ve duoc). ESCROW_PAYMENT_EXPIRED moi (2026-11-14) - het han chuyen
  // khoan giu tien, bao cho Poster.
  | 'BOOKING_CANCELLED_BY_POSTER' | 'ESCROW_PAYMENT_EXPIRED'
  // 5 loai cua luong "Poster moi Tasker nhan viec" (hop nhat ve module Task 2026-11-16) -
  // RECEIVED/EXPIRED/REVOKED bao cho Tasker duoc moi, ACCEPTED/DECLINED bao lai cho Poster.
  | 'TASK_INVITE_RECEIVED' | 'TASK_INVITE_ACCEPTED' | 'TASK_INVITE_DECLINED'
  | 'TASK_INVITE_EXPIRED' | 'TASK_INVITE_REVOKED'
  | 'BOOKING_TASKER_MOVING' | 'BOOKING_TASKER_ARRIVED'
  | 'KYC_APPROVED' | 'KYC_REJECTED' | 'CERTIFICATION_APPROVED' | 'CERTIFICATION_REJECTED'
  | 'EXTRA_COST_SUBMITTED' | 'EXTRA_COST_REJECTED'
  // Nhac lich 20:00 toi hom truoc ngay hen, gui ca Poster lan Tasker (2026-11-04).
  | 'BOOKING_SCHEDULE_REMINDER'
  | 'TASK_OVERDUE' | 'TASK_OVERDUE_APPLICANT' | 'TASK_EXPIRED'
  // Co viec gap moi phu hop nang luc, gui Tasker dang bat "Nhan viec gap" (2026-11-15).
  | 'TASK_URGENT_NEW'
  // 4 loai cua module Khieu nai (2026-11-17): FILED bao Tasker bi khieu nai, PROPOSAL_RECEIVED/
  // PROPOSAL_REJECTED bao trong luc thuong luong, VERDICT_GIVEN bao ca 2 ben khi Admin ket luan.
  | 'COMPLAINT_FILED' | 'COMPLAINT_PROPOSAL_RECEIVED' | 'COMPLAINT_PROPOSAL_REJECTED' | 'COMPLAINT_VERDICT_GIVEN'
  // 4 loai cua tinh nang "Tasker khong den dung gio hen" + "Tasker tu huy giua chung" (V152,
  // 2026-12-17). WARNING/VIOLATION_RECORDED gui cho Tasker; CANCELLED_NO_SHOW/CANCELLED_MID_JOB
  // gui cho Poster chu task - ca 4 deu kem taskId + applicationId (xem NotificationFacadeImpl).
  | 'BOOKING_NO_SHOW_WARNING' | 'BOOKING_CANCELLED_NO_SHOW' | 'TASKER_VIOLATION_RECORDED' | 'BOOKING_CANCELLED_MID_JOB'

// Khop dung vn.taskconnect.notification.api.NotificationRecipientRole - vai tro cua nguoi nhan trong giao dich.
export type NotificationRecipientRole = 'POSTER' | 'TASKER'

// Khop dung vn.taskconnect.notification.dto.response.NotificationItemResponse.
export interface NotificationItemResponse {
  id: string
  type: NotificationType
  // Thong bao nay gui cho minh o vai tro nao - null voi dong cu khong xac dinh duoc (V100).
  recipientRole: NotificationRecipientRole | null
  title: string
  body: string
  taskId: string | null
  applicationId: string | null
  // Chi khac null cho 3 loai PRICE_PROPOSAL_* - dung de cuon thang toi dung card trong khung chat.
  chatMessageId: string | null
  // Chi khac null cho 4 loai COMPLAINT_* - dung de dieu huong thang toi /khieu-nai/{id}.
  complaintId: string | null
  moneyRelated: boolean
  read: boolean
  createdAt: string
}

// Khop dung vn.taskconnect.common.response.PageResponse.
export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

// Khop dung vn.taskconnect.notification.dto.response.NotificationPushMessage - payload publish
// qua WebSocket toi "/user/queue/notifications" (xem useAppShellSocket.ts).
export interface NotificationPushMessage {
  type: NotificationType
  taskId: string | null
  applicationId: string | null
  unreadCount: number
}

/**
 * Trang "Thong bao" (UC17) cua tai khoan dang dang nhap - phan trang, moi nhat truoc. unreadOnly cho
 * tab "Chua doc", role cho chip "Dang viec"/"Nhan viec" (bo trong = moi vai tro).
 */
export function listNotifications(unreadOnly: boolean, page = 0, size = 20, role?: NotificationRecipientRole) {
  const roleParam = role ? `&role=${role}` : ''
  return apiFetch<PageResponse<NotificationItemResponse>>(
    `/notifications?unreadOnly=${unreadOnly}&page=${page}&size=${size}${roleParam}`,
  )
}

/** So badge chuong hien tai - goi lai thuong xuyen tu AppShell, tach rieng khoi listNotifications() cho nhe. */
export function getUnreadNotificationCount() {
  return apiFetch<number>('/notifications/unread-count')
}

/** Danh dau 1 thong bao da doc. */
export function markNotificationRead(notificationId: string) {
  return apiFetch<void>(`/notifications/${notificationId}/read`, { method: 'POST' })
}

/** "Danh dau da doc het" - danh dau toan bo thong bao chua doc cua chinh minh. */
export function markAllNotificationsRead() {
  return apiFetch<void>('/notifications/read-all', { method: 'POST' })
}

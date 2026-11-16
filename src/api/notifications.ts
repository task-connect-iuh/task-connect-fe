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
  | 'RESCHEDULE_PROPOSAL_CREATED' | 'RESCHEDULE_PROPOSAL_ACCEPTED' | 'RESCHEDULE_PROPOSAL_REJECTED'
  // BOOKING_CANCELLED_BY_POSTER da co o BE tu lau nhung FE chua tung khai bao (TYPE_ICON[type] ra
  // undefined -> Icon khong ve duoc). ESCROW_PAYMENT_EXPIRED moi (2026-11-14) - het han chuyen
  // khoan giu tien, bao cho Poster.
  | 'BOOKING_CANCELLED_BY_POSTER' | 'ESCROW_PAYMENT_EXPIRED'
  // 5 loai cua luong "Poster moi Tasker nhan viec" (hop nhat ve module Task 2026-11-16) -
  // RECEIVED/EXPIRED/REVOKED bao cho Tasker duoc moi, ACCEPTED/DECLINED bao lai cho Poster.
  | 'TASK_INVITE_RECEIVED' | 'TASK_INVITE_ACCEPTED' | 'TASK_INVITE_DECLINED'
  | 'TASK_INVITE_EXPIRED' | 'TASK_INVITE_REVOKED'

// Khop dung vn.taskconnect.notification.dto.response.NotificationItemResponse.
export interface NotificationItemResponse {
  id: string
  type: NotificationType
  title: string
  body: string
  taskId: string | null
  applicationId: string | null
  // Chi khac null cho 3 loai PRICE_PROPOSAL_* - dung de cuon thang toi dung card trong khung chat.
  chatMessageId: string | null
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

/** Trang "Thong bao" (UC17) cua tai khoan dang dang nhap - phan trang, moi nhat truoc. unreadOnly cho tab "Chua doc". */
export function listNotifications(unreadOnly: boolean, page = 0, size = 20) {
  return apiFetch<PageResponse<NotificationItemResponse>>(
    `/notifications?unreadOnly=${unreadOnly}&page=${page}&size=${size}`,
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

import { create } from 'zustand'
import type { NotificationPushMessage } from '../api/notifications.ts'

interface NotificationState {
  unreadCount: number
  // Ban tin moi nhat nhan qua WebSocket (xem useAppShellSocket.ts) - trang nao dang mo dung
  // du lieu bi anh huong (vd TaskCandidatesPage khi type=TASK_APPLICATION_CREATED dung taskId)
  // tu useEffect theo doi gia tri nay de tu lam moi, khong bat nguoi dung F5 (quyet dinh nguoi
  // dung "man hinh dang mo tu cap nhat", xem docs/adr/ADR-005). Du an khong dung React Query nen
  // khong co queryClient.invalidateQueries - day la co che thay the don gian hon, dung Zustand
  // (da la cong cu quan ly state dung chung san co cua du an) thay vi them thu vien moi.
  lastPush: NotificationPushMessage | null
  setUnreadCount: (count: number) => void
  receivePush: (message: NotificationPushMessage) => void
}

export const useNotificationStore = create<NotificationState>((set) => ({
  unreadCount: 0,
  lastPush: null,
  setUnreadCount: (count) => set({ unreadCount: count }),
  receivePush: (message) => set({ unreadCount: message.unreadCount, lastPush: message }),
}))

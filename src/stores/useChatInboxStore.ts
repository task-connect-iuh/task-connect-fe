import { create } from 'zustand'

// Badge rieng cho Inbox tin nhan, tach biet khoi useNotificationStore (quyet dinh nguoi dung:
// tin nhan KHONG gop vao trung tam thong bao, xem docs/PROGRESS-NOTIFICATION-MODULE.md). Chi
// giu 1 so tong hop (cong don unreadCount cua moi hoi thoai, xem useAppShellSocket.ts) - khong
// can luu chi tiet tung hoi thoai o day, InboxPage.tsx da tu quan ly rieng khi mo.
interface ChatInboxState {
  unreadCount: number
  setUnreadCount: (count: number) => void
}

export const useChatInboxStore = create<ChatInboxState>((set) => ({
  unreadCount: 0,
  setUnreadCount: (count) => set({ unreadCount: count }),
}))

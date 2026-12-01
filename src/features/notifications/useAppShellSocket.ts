import { useEffect } from 'react'
import { Client } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import { useNotificationStore } from '../../stores/useNotificationStore.ts'
import { useChatInboxStore } from '../../stores/useChatInboxStore.ts'
import { getInbox } from '../../api/chat.ts'
import type { NotificationPushMessage } from '../../api/notifications.ts'

// Cung endpoint STOMP voi useChatSocket.ts (backend chi co 1 broker in-process duy nhat, xem
// WebSocketConfig.java) - cung VITE_WS_BASE_URL giong WS_URL cua useChatSocket.ts.
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8080'}/ws`

/**
 * Ket noi STOMP DUY NHAT cho ca 2 badge song trong AppShell.tsx (chuong Thong bao + so Tin
 * nhan chua doc) - mount 1 lan trong AppShell (luon mounted sau dang nhap), gop chung 1
 * Client thay vi mo 2 ket noi rieng (tung badge mot) de do lang phi.
 *
 * - "/user/queue/notifications" (UC17): backend da tinh san unreadCount, ghi thang vao
 *   useNotificationStore, khong can goi lai API nao.
 * - "/user/queue/inbox": kenh nay CHI mang applicationId vua doi (InboxPingEvent), KHONG mang
 *   san tong so chua doc (dung cho InboxPage tu quyet dinh refetch dung hoi thoai nao dang mo,
 *   xem useChatSocket.ts) - nen moi lan nhan ping o day phai goi lai GET /chat/inbox?tab=ALL
 *   roi cong don unreadCount cua tung hoi thoai de co tong moi, ghi vao useChatInboxStore.
 *   Khong them API moi o backend - tai su dung dung endpoint InboxPage.tsx da dung.
 */
export function useAppShellSocket() {
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  useEffect(() => {
    if (!accessToken) return undefined

    const refreshChatUnreadCount = () => {
      getInbox('ALL')
        // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co hoi thoai nao).
        .then((items) => (items ?? []).reduce((sum, item) => sum + item.unreadCount, 0))
        .then((total) => useChatInboxStore.getState().setUnreadCount(total))
        .catch(() => {})
    }

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe('/user/queue/notifications', (frame) => {
        const message: NotificationPushMessage = JSON.parse(frame.body)
        useNotificationStore.getState().receivePush(message)
      })
      client.subscribe('/user/queue/inbox', refreshChatUnreadCount)
      refreshChatUnreadCount()
    }
    client.activate()

    return () => {
      client.deactivate()
    }
  }, [accessToken])
}

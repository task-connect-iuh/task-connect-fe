import { useEffect, useRef } from 'react'
import { Client } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'

// Cung endpoint STOMP voi useChatSocket.ts/useBookingLocationSocket.ts/useBookingStatusSocket.ts.
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8080'}/ws`

interface UseReviewsSocketOptions {
  /** Application dang theo doi danh gia, null nghia la chua can nghe gi. */
  applicationId: string | null
  /** Goi khi co danh gia moi/vua doi (khong kem du lieu - luon tu goi lai GET /reviews de lay du lieu that). */
  onReviewsChanged: () => void
}

/**
 * Nhan tin hieu "danh gia cua application nay vua doi" qua WebSocket
 * ("/topic/booking/{applicationId}/reviews", 2026-10-07) - dung cho BEN DA GUI DANH GIA TRUOC DO
 * (dang dung im o the "cho doi phuong") de biet ngay khi danh gia duoc CONG KHAI CA HAI, khong
 * can tai lai trang. Truoc tinh nang nay chi co tin nhan he thong trong Chat la realtime, con
 * chinh du lieu reviewPair hien tren man hinh khong tu cap nhat (xem
 * docs/PROGRESS-REVIEW-MODULE.md). Cung pattern voi useBookingStatusSocket.ts: chi ket noi khi
 * applicationId khac null.
 */
export function useReviewsSocket({ applicationId, onReviewsChanged }: UseReviewsSocketOptions) {
  const onReviewsChangedRef = useRef(onReviewsChanged)
  onReviewsChangedRef.current = onReviewsChanged
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  useEffect(() => {
    if (!accessToken || !applicationId) return undefined

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe(`/topic/booking/${applicationId}/reviews`, () => onReviewsChangedRef.current())
    }
    client.activate()

    return () => {
      client.deactivate()
    }
  }, [accessToken, applicationId])
}

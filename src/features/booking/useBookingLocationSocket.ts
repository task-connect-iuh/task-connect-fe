import { useEffect, useRef } from 'react'
import { Client } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'

// Cung endpoint STOMP voi useChatSocket.ts (WebSocketConfig.java chi co 1 endpoint "/ws" cho
// toan he thong) - xem TODO tuong tu o do ve chuyen sang bien moi truong.
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL ?? 'ws://localhost:8080'}/ws`

/** Khop payload BookingLocationPublisher.BookingLocationPing.java. */
export interface BookingLocationPing {
  lat: number
  lng: number
  updatedAt: string
}

interface UseBookingLocationSocketOptions {
  /** Application dang theo doi vi tri Tasker, null nghia la chua can nghe gi (chua MOVING). */
  applicationId: string | null
  onLocation: (ping: BookingLocationPing) => void
}

/**
 * Nhan vi tri live cua Tasker qua WebSocket ("/topic/booking/{applicationId}/location") - dung
 * o phia Poster khi booking dang MOVING/ARRIVED/WORKING. Rieng client voi useChatSocket.ts
 * (khong dung chung 1 ket noi) de khong phai sua vong doi ket noi dai hoi cua InboxPage chi vi
 * nhu cau rieng cua man hinh nay - chi tao ket noi khi applicationId khac null, dong ngay khi
 * null (khac useChatSocket luon giu ket noi suot phien Inbox).
 */
export function useBookingLocationSocket({ applicationId, onLocation }: UseBookingLocationSocketOptions) {
  const onLocationRef = useRef(onLocation)
  onLocationRef.current = onLocation
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  useEffect(() => {
    if (!accessToken || !applicationId) return undefined

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe(`/topic/booking/${applicationId}/location`, (frame) => onLocationRef.current(JSON.parse(frame.body)))
    }
    client.activate()

    return () => {
      client.deactivate()
    }
  }, [accessToken, applicationId])
}

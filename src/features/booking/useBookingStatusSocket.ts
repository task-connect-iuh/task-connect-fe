import { useEffect, useRef } from 'react'
import { Client } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import type { BookingStatus } from '../../api/tasks.ts'

// Cung endpoint STOMP voi useChatSocket.ts/useBookingLocationSocket.ts.
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL ?? 'ws://localhost:8080'}/ws`

/** Khop payload BookingRealtimePublisher.BookingStatusPing.java. */
export interface BookingStatusPing {
  status: BookingStatus
  updatedAt: string
}

interface UseBookingStatusSocketOptions {
  /** Application dang theo doi trang thai, null nghia la chua can nghe gi. */
  applicationId: string | null
  onStatusChange: (ping: BookingStatusPing) => void
}

/**
 * Nhan thay doi trang thai booking qua WebSocket ("/topic/booking/{applicationId}/status") -
 * dung o CA HAI phia (Poster va Tasker) de ben KHONG hanh dong thay duoc ngay buoc moi (vd
 * Poster thay "Tasker da bat dau di chuyen" ma khong can tai lai trang) - truoc tinh nang nay,
 * chi co SYSTEM message trong Chat la realtime, con the trang thai chinh cua PostAssignmentFlow
 * phai doi tai lai trang (xem docs/PROGRESS-BOOKING-MODULE.md). Rieng client voi
 * useChatSocket.ts/useBookingLocationSocket.ts, cung pattern: chi ket noi khi applicationId
 * khac null, dong ngay khi null.
 */
export function useBookingStatusSocket({ applicationId, onStatusChange }: UseBookingStatusSocketOptions) {
  const onStatusChangeRef = useRef(onStatusChange)
  onStatusChangeRef.current = onStatusChange
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  useEffect(() => {
    if (!accessToken || !applicationId) return undefined

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe(`/topic/booking/${applicationId}/status`, (frame) => onStatusChangeRef.current(JSON.parse(frame.body)))
    }
    client.activate()

    return () => {
      client.deactivate()
    }
  }, [accessToken, applicationId])
}

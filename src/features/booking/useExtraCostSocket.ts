import { useEffect, useRef } from 'react'
import { Client } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import type { ExtraCostMoneySummaryResponse } from '../../api/tasks.ts'

// Cung endpoint STOMP voi useBookingStatusSocket.ts/useChatSocket.ts/useBookingLocationSocket.ts.
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8080'}/ws`

interface UseExtraCostSocketOptions {
  /** Application dang theo doi tien chi phi phat sinh, null nghia la chua can nghe gi. */
  applicationId: string | null
  onSummaryChange: (summary: ExtraCostMoneySummaryResponse) => void
}

/**
 * Nhan ExtraCostMoneySummaryResponse moi qua WebSocket ("/topic/booking/{applicationId}/extra-costs",
 * xem TaskExtraCostRealtimePublisher ben BE) - dung o CA HAI phia (Poster va Tasker) de ben KHONG
 * hanh dong thay ngay moi lan co batch moi/duyet/tu choi/thu hoi/nap them, khong can tai lai
 * trang (2026-10-14, yeu cau nguoi dung). Cung pattern voi useBookingStatusSocket.ts - rieng
 * client, chi ket noi khi applicationId khac null, dong ngay khi null. Gui nguyen summary thay vi
 * 1 "ping" bao doi de khoi phai goi lai getExtraCostSummary() REST sau khi nhan tin.
 */
export function useExtraCostSocket({ applicationId, onSummaryChange }: UseExtraCostSocketOptions) {
  const onSummaryChangeRef = useRef(onSummaryChange)
  onSummaryChangeRef.current = onSummaryChange
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  useEffect(() => {
    if (!accessToken || !applicationId) return undefined

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe(`/topic/booking/${applicationId}/extra-costs`, (frame) => onSummaryChangeRef.current(JSON.parse(frame.body)))
    }
    client.activate()

    return () => {
      client.deactivate()
    }
  }, [accessToken, applicationId])
}

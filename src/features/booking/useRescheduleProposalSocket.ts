import { useEffect, useRef } from 'react'
import { Client } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import type { ChatMessageResponse } from '../../api/chat.ts'

// Cung endpoint STOMP voi useBookingStatusSocket.ts/useExtraCostSocket.ts/useChatSocket.ts.
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8080'}/ws`

interface UseRescheduleProposalSocketOptions {
  /** Application dang theo doi de xuat doi lich, null nghia la chua can nghe gi. */
  applicationId: string | null
  onProposalChange: (message: ChatMessageResponse) => void
}

/**
 * Nhan trang thai de xuat doi lich (RESCHEDULE_PROPOSAL) moi qua WebSocket
 * ("/topic/booking/{applicationId}/reschedule-proposal", xem ChatRescheduleProposalRealtimePublisher
 * ben BE) - dung o CA HAI phia (Poster va Tasker) de ben KHONG hanh dong thay ngay moi lan co de
 * xuat moi/Dong y/Tu choi/Thu hoi, khong can tai lai trang hay mo Tin nhan. Cung pattern voi
 * useExtraCostSocket.ts - rieng client, chi ket noi khi applicationId khac null, dong ngay khi
 * null. Gui nguyen ChatMessageResponse (khong phai 1 "ping") de FE doc thang proposalStatus thay
 * vi phai goi lai REST GET .../reschedule-proposals/pending.
 */
export function useRescheduleProposalSocket({ applicationId, onProposalChange }: UseRescheduleProposalSocketOptions) {
  const onProposalChangeRef = useRef(onProposalChange)
  onProposalChangeRef.current = onProposalChange
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  useEffect(() => {
    if (!accessToken || !applicationId) return undefined

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe(`/topic/booking/${applicationId}/reschedule-proposal`, (frame) => onProposalChangeRef.current(JSON.parse(frame.body)))
    }
    client.activate()

    return () => {
      client.deactivate()
    }
  }, [accessToken, applicationId])
}

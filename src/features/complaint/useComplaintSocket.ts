import { useEffect, useRef } from 'react'
import { Client, type StompSubscription } from '@stomp/stompjs'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import type { ComplaintMessageSummary, ComplaintSummary } from '../../api/complaint.ts'

// Cung WS_URL voi useChatSocket.ts ("/ws", khong tien to "/api/v1", khong SockJS).
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8080'}/ws`

interface UseComplaintSocketOptions {
  /** Khieu nai dang mo tren man hinh - null nghia la chua chon, khong subscribe gi. */
  complaintId: string | null
  /** Tin nhan/de xuat/he thong moi vao thread - topic "/topic/complaints/{id}". */
  onMessage: (message: ComplaintMessageSummary) => void
  /** Trang thai khieu nai vua doi (AGREED/WITHDRAWN/ARBITRATION/RESOLVED/REJECTED) - topic "/topic/complaints/{id}/status". */
  onStatusChange: (complaint: ComplaintSummary) => void
}

/**
 * Ket noi STOMP that toi backend cho 1 khieu nai dang mo - mirror useChatSocket.ts nhung don gian
 * hon (khong co queue inbox rieng): chi 2 topic cua DUNG complaintId dang xem, xem Javadoc
 * ComplaintWebSocketPublisher (BE). Doi complaintId -> doi subscribe, khong dong/mo lai client.
 */
export function useComplaintSocket({ complaintId, onMessage, onStatusChange }: UseComplaintSocketOptions) {
  const onMessageRef = useRef(onMessage)
  const onStatusChangeRef = useRef(onStatusChange)
  onMessageRef.current = onMessage
  onStatusChangeRef.current = onStatusChange

  const complaintIdRef = useRef(complaintId)
  complaintIdRef.current = complaintId

  const clientRef = useRef<Client | null>(null)
  const messageSubscriptionRef = useRef<StompSubscription | null>(null)
  const statusSubscriptionRef = useRef<StompSubscription | null>(null)
  const accessToken = useAuthStore((state) => state.session?.accessToken)

  const subscribeToComplaintTopics = (client: Client, id: string | null) => {
    messageSubscriptionRef.current?.unsubscribe()
    statusSubscriptionRef.current?.unsubscribe()
    if (!id) {
      messageSubscriptionRef.current = null
      statusSubscriptionRef.current = null
      return
    }
    messageSubscriptionRef.current = client.subscribe(`/topic/complaints/${id}`, (frame) => onMessageRef.current(JSON.parse(frame.body)))
    statusSubscriptionRef.current = client.subscribe(`/topic/complaints/${id}/status`, (frame) => onStatusChangeRef.current(JSON.parse(frame.body)))
  }

  useEffect(() => {
    if (!accessToken) return undefined

    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => subscribeToComplaintTopics(client, complaintIdRef.current)
    client.activate()
    clientRef.current = client

    return () => {
      client.deactivate()
      clientRef.current = null
      messageSubscriptionRef.current = null
      statusSubscriptionRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  useEffect(() => {
    const client = clientRef.current
    if (client?.connected) subscribeToComplaintTopics(client, complaintId)
  }, [complaintId])
}

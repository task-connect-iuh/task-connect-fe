import { apiFetch } from './client.ts'

// Khop dung vn.taskconnect.chat.api.CallSignalType cua backend (2026-11-16, cuoc goi thoai trong app). Client gui
// INVITE/ACCEPT/REJECT/CANCEL/END/OFFER/ANSWER/CANDIDATE; RINGING do may nguoi nhan gui khi da hien man cuoc goi den;
// BUSY/UNAVAILABLE/MISSED chi do server day xuong.
export type CallSignalType =
  | 'INVITE' | 'RINGING' | 'ACCEPT' | 'REJECT' | 'CANCEL' | 'END' | 'OFFER' | 'ANSWER' | 'CANDIDATE'
  | 'BUSY' | 'UNAVAILABLE' | 'MISSED'

/** Tin bao hieu server day toi "/user/queue/call" - khop CallPushMessage. payload la JSON cua SDP/ICE candidate. */
export interface CallPushMessage {
  type: CallSignalType
  applicationId: string
  callId: string
  fromAccountId: string | null
  fromName: string | null
  payload: string | null
}

export interface IceServer {
  urls: string[]
  username?: string
  credential?: string
}

/** Gui 1 tin bao hieu cuoc goi - server kiem tra quyen/cua so goi roi chuyen tiep cho ben con lai qua WebSocket. */
export function sendCallSignal(applicationId: string, body: { type: CallSignalType, callId: string, payload?: string }) {
  return apiFetch<void>(`/chat/applications/${applicationId}/call/signal`, { method: 'POST', body })
}

/** May chu ICE (STUN, kem TURN neu backend da cau hinh) de dung RTCPeerConnection. */
export function getIceServers(applicationId: string) {
  return apiFetch<{ iceServers: IceServer[] }>(`/chat/applications/${applicationId}/call/ice-servers`)
}

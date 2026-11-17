import { create } from 'zustand'
import { ApiError } from '../../api/client.ts'
import { getIceServers, sendCallSignal } from '../../api/call.ts'
import type { CallPushMessage, CallSignalType } from '../../api/call.ts'
import { useToastStore } from '../../stores/useToastStore.ts'
import { startRingtone, stopRingtone } from './ringtone.ts'

// Cuoc goi thoai trong app (WebRTC, 2026-11-16, quyet dinh nguoi dung: chi do chuong khi nguoi nhan dang mo app).
// Trang thai + dong co nam o MODULE (khong phai component) de song sot qua viec doi trang (AppShell remount) - CallHost.tsx
// chi nhan tin bao hieu tu WebSocket va ve giao dien. Tin bao hieu di qua backend (REST gui, "/user/queue/call" nhan),
// am thanh di thang giua hai trinh duyet (hoac qua TURN neu backend cau hinh).

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active'

interface CallState {
  phase: CallPhase
  applicationId: string | null
  callId: string | null
  peerName: string
  muted: boolean
  /** Moc bat dau noi may (ms), de hien dong ho. */
  answeredAt: number | null
  /** Ben goi: may nguoi nhan da xac nhan dang do chuong (RINGING) - false thi hien "Dang ket noi". */
  ringing: boolean
}

const IDLE: CallState = {
  phase: 'idle', applicationId: null, callId: null, peerName: '', muted: false, answeredAt: null, ringing: false,
}

export const useCallStore = create<CallState>(() => IDLE)

// Mat ket noi tam thoi (disconnected) chi ket thuc cuoc goi neu keo dai qua so giay nay - mang chap chon thuong tu hoi phuc.
const DISCONNECT_GRACE_MS = 8000

let pc: RTCPeerConnection | null = null
let localStream: MediaStream | null = null
let remoteAudio: HTMLAudioElement | null = null
let pendingCandidates: RTCIceCandidateInit[] = []
let disconnectTimer: ReturnType<typeof setTimeout> | null = null

function toast(message: string) {
  useToastStore.getState().pushToast('danger', message)
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

/** Gui 1 tin bao hieu cho cuoc goi hien tai, loi mang chi bo qua (tin khac van tiep tuc, mat ket noi se tu ket thuc). */
function signal(type: CallSignalType, payload?: unknown) {
  const { applicationId, callId } = useCallStore.getState()
  if (!applicationId || !callId) return Promise.resolve()
  return sendCallSignal(applicationId, { type, callId, payload: payload === undefined ? undefined : JSON.stringify(payload) })
    .catch(() => {})
}

/** Don dep toan bo: dong ket noi, tat micro, dung chuong, ve trang thai idle. notice != null thi bao nguoi dung 1 dong. */
function cleanup(notice?: string) {
  if (disconnectTimer) clearTimeout(disconnectTimer)
  disconnectTimer = null
  pc?.close()
  pc = null
  localStream?.getTracks().forEach((track) => track.stop())
  localStream = null
  if (remoteAudio) {
    remoteAudio.srcObject = null
    remoteAudio = null
  }
  pendingCandidates = []
  stopRingtone()
  useCallStore.setState(IDLE)
  if (notice) toast(notice)
}

/** Xin quyen micro; null (da bao loi) neu bi tu choi hoac khong co thiet bi. */
async function acquireMicrophone(): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Trình duyệt này không hỗ trợ gọi thoại (cần HTTPS và quyền micro).')
    return null
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch {
    toast('Không dùng được micro. Hãy cho phép quyền micro cho trang này rồi thử lại.')
    return null
  }
}

/** Dung RTCPeerConnection: gan micro cuc bo, phat am thanh ben kia, day ICE candidate qua backend, theo doi trang thai ket noi. */
async function createPeerConnection(applicationId: string, stream: MediaStream) {
  const { iceServers } = await getIceServers(applicationId)
  const connection = new RTCPeerConnection({ iceServers })
  stream.getTracks().forEach((track) => connection.addTrack(track, stream))
  connection.onicecandidate = (event) => {
    if (event.candidate) void signal('CANDIDATE', event.candidate.toJSON())
  }
  connection.ontrack = (event) => {
    remoteAudio ??= new Audio()
    remoteAudio.srcObject = event.streams[0]
    void remoteAudio.play().catch(() => {})
  }
  connection.onconnectionstatechange = () => {
    if (connection !== pc) return
    if (connection.connectionState === 'connected') {
      if (disconnectTimer) clearTimeout(disconnectTimer)
      disconnectTimer = null
      if (useCallStore.getState().phase !== 'active') useCallStore.setState({ phase: 'active', answeredAt: Date.now() })
    } else if (connection.connectionState === 'failed') {
      void signal('END')
      cleanup('Cuộc gọi bị mất kết nối.')
    } else if (connection.connectionState === 'disconnected') {
      disconnectTimer ??= setTimeout(() => {
        if (connection === pc && connection.connectionState !== 'connected') {
          void signal('END')
          cleanup('Cuộc gọi bị mất kết nối.')
        }
      }, DISCONNECT_GRACE_MS)
    }
  }
  pc = connection
}

/** Them cac ICE candidate den som (truoc khi co remote description) vao ket noi. */
async function flushPendingCandidates() {
  const queued = pendingCandidates
  pendingCandidates = []
  for (const candidate of queued) {
    await pc?.addIceCandidate(candidate).catch(() => {})
  }
}

/** Bam "Goi": xin micro, gui INVITE; neu server tu choi (ngoai cua so goi...) thi bao loi va ve idle. */
export async function startCall(applicationId: string, peerName: string) {
  if (useCallStore.getState().phase !== 'idle') return
  const stream = await acquireMicrophone()
  if (!stream) return
  localStream = stream
  const callId = crypto.randomUUID()
  useCallStore.setState({ ...IDLE, phase: 'outgoing', applicationId, callId, peerName })
  try {
    await sendCallSignal(applicationId, { type: 'INVITE', callId })
  } catch (error) {
    cleanup(errorMessage(error, 'Không thể bắt đầu cuộc gọi, thử lại sau.'))
  }
}

/** Bam "Nghe" (ben duoc goi): xin micro, dung ket noi san sang nhan OFFER roi gui ACCEPT. */
export async function acceptCall() {
  const { phase, applicationId } = useCallStore.getState()
  if (phase !== 'incoming' || !applicationId) return
  stopRingtone()
  const stream = await acquireMicrophone()
  if (!stream) {
    void signal('REJECT')
    cleanup()
    return
  }
  localStream = stream
  try {
    await createPeerConnection(applicationId, stream)
    useCallStore.setState({ phase: 'connecting' })
    await signal('ACCEPT')
  } catch (error) {
    void signal('REJECT')
    cleanup(errorMessage(error, 'Không thể nhận cuộc gọi, thử lại sau.'))
  }
}

/** Bam "Tu choi" (ben duoc goi). */
export function rejectCall() {
  void signal('REJECT')
  cleanup()
}

/** Bam "Ket thuc"/"Huy": huy neu con do chuong (ben goi), tu choi neu dang bi goi, nguoc lai ket thuc cuoc goi dang noi. */
export function hangUp() {
  const { phase } = useCallStore.getState()
  if (phase === 'incoming') {
    rejectCall()
    return
  }
  void signal(phase === 'outgoing' ? 'CANCEL' : 'END')
  cleanup()
}

/** Bat/tat micro cuc bo (khong bao cho ben kia). */
export function toggleMute() {
  const muted = !useCallStore.getState().muted
  localStream?.getAudioTracks().forEach((track) => { track.enabled = !muted })
  useCallStore.setState({ muted })
}

/** Ben goi nhan ACCEPT: dung ket noi, tao OFFER va gui di. */
async function onAccepted() {
  const { phase, applicationId } = useCallStore.getState()
  if (phase !== 'outgoing' || !applicationId || !localStream) return
  try {
    useCallStore.setState({ phase: 'connecting' })
    await createPeerConnection(applicationId, localStream)
    const offer = await pc!.createOffer()
    await pc!.setLocalDescription(offer)
    await signal('OFFER', offer)
  } catch (error) {
    void signal('END')
    cleanup(errorMessage(error, 'Không thể kết nối cuộc gọi.'))
  }
}

/** Ben duoc goi nhan OFFER: dat remote description, tao ANSWER va gui lai. */
async function onOffer(sdp: RTCSessionDescriptionInit) {
  if (!pc) return
  try {
    await pc.setRemoteDescription(sdp)
    await flushPendingCandidates()
    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)
    await signal('ANSWER', answer)
  } catch {
    void signal('END')
    cleanup('Không thể kết nối cuộc gọi.')
  }
}

/** Ben goi nhan ANSWER: dat remote description. */
async function onAnswer(sdp: RTCSessionDescriptionInit) {
  if (!pc) return
  try {
    await pc.setRemoteDescription(sdp)
    await flushPendingCandidates()
  } catch {
    void signal('END')
    cleanup('Không thể kết nối cuộc gọi.')
  }
}

/** Xu ly 1 tin bao hieu server day xuong (goi tu CallHost). Tin cua cuoc goi khac (callId khong khop) bi bo qua. */
export function handleCallPush(message: CallPushMessage) {
  const state = useCallStore.getState()
  if (message.type === 'INVITE') {
    if (state.phase !== 'idle') {
      // Dang trong cuoc goi khac: tu choi tu dong (server chi chan BUSY theo tung application).
      void sendCallSignal(message.applicationId, { type: 'REJECT', callId: message.callId }).catch(() => {})
      return
    }
    useCallStore.setState({
      ...IDLE, phase: 'incoming', applicationId: message.applicationId, callId: message.callId,
      peerName: message.fromName ?? 'Người dùng',
    })
    startRingtone()
    // Xac nhan cho server la may nay dang do chuong (nguoi goi doi sang "Dang do chuong"). Server tu choi (cuoc goi da het,
    // vd tin moi den tre sau khi app thuc day) thi bo cuoc goi nay luon.
    void sendCallSignal(message.applicationId, { type: 'RINGING', callId: message.callId })
      .catch(() => { if (useCallStore.getState().callId === message.callId) cleanup() })
    return
  }
  if (state.callId !== message.callId) return
  switch (message.type) {
    case 'RINGING':
      if (state.phase === 'outgoing') useCallStore.setState({ ringing: true })
      break
    case 'ACCEPT':
      void onAccepted()
      break
    case 'OFFER':
      if (message.payload) void onOffer(JSON.parse(message.payload) as RTCSessionDescriptionInit)
      break
    case 'ANSWER':
      if (message.payload) void onAnswer(JSON.parse(message.payload) as RTCSessionDescriptionInit)
      break
    case 'CANDIDATE': {
      if (!message.payload) break
      const candidate = JSON.parse(message.payload) as RTCIceCandidateInit
      if (pc?.remoteDescription) void pc.addIceCandidate(candidate).catch(() => {})
      else pendingCandidates.push(candidate)
      break
    }
    case 'REJECT':
      cleanup(`${state.peerName || 'Người kia'} đã từ chối cuộc gọi.`)
      break
    case 'BUSY':
      cleanup('Người kia đang trong một cuộc gọi khác.')
      break
    case 'UNAVAILABLE':
      cleanup('Chưa liên lạc được, người kia không mở ứng dụng. Hãy nhắn tin cho họ.')
      break
    case 'MISSED':
      cleanup(state.phase === 'incoming' ? undefined : 'Người kia không nghe máy. Hãy nhắn tin cho họ.')
      break
    case 'CANCEL':
    case 'END':
      cleanup(state.phase === 'incoming' ? undefined : 'Cuộc gọi đã kết thúc.')
      break
    default:
      break
  }
}

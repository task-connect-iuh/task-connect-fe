import { useEffect, useState } from 'react'
import { Client } from '@stomp/stompjs'
import { Avatar } from '@ds/components/core/Avatar'
import { Button } from '@ds/components/core/Button'
import { Icon } from '@ds/components/core/Icon'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import type { CallPushMessage } from '../../api/call.ts'
import { acceptCall, handleCallPush, hangUp, rejectCall, toggleMute, useCallStore } from './callManager.ts'
import type { CallPhase } from './callManager.ts'

// Cung endpoint STOMP voi cac hook socket khac (backend chi co 1 broker in-process, xem WebSocketConfig.java).
const WS_URL = `${import.meta.env.VITE_WS_BASE_URL ?? 'ws://localhost:8080'}/ws`

/** "02:05" tu so giay. */
function formatDuration(totalSeconds: number) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}`
}

/** Dong ho cuoc goi: cap nhat moi giay tu moc bat dau noi may. */
function CallTimer({ answeredAt }: { answeredAt: number }) {
  const [now, setNow] = useState(answeredAt)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="tc-num">{formatDuration(Math.max(0, Math.floor((now - answeredAt) / 1000)))}</span>
}

/** Anh dai dien kem 3 vong song lan ra khi dang cho (xem .tc-call-avatar trong index.css). */
function CallAvatar({ name, size, waiting }: { name: string, size: number, waiting: boolean }) {
  return (
    <span className="tc-call-avatar" data-waiting={waiting ? 'true' : 'false'} style={{ width: size, height: size }}>
      <span className="tc-call-avatar__ring" />
      <span className="tc-call-avatar__ring" />
      <span className="tc-call-avatar__ring" />
      <Avatar name={name} size={size} />
    </span>
  )
}

/** Dong trang thai duoi ten nguoi goi theo tung giai doan cuoc goi. */
function statusText(phase: CallPhase, ringing: boolean) {
  if (phase === 'incoming') return 'Đang gọi cho bạn qua TaskConnect'
  // Chi bao "Dang do chuong" khi may nguoi nhan da xac nhan RINGING, truoc do la "Dang ket noi".
  if (phase === 'outgoing') return ringing ? 'Đang đổ chuông…' : 'Đang kết nối…'
  if (phase === 'connecting') return 'Đang kết nối…'
  return null
}

// Khung tham chieu chung cho ca hop thoai cuoc goi den lan the noi: nen teal dam cua DS, chu sang.
const DARK_SURFACE = {
  background: 'var(--teal-900)', color: 'var(--text-on-brand)', border: 'var(--bw) solid var(--teal-700)',
  boxShadow: 'var(--shadow-overlay)',
} as const

/**
 * Mount 1 lan o goc ung dung (App.tsx, canh ToastContainer) de ket noi WebSocket nhan tin bao hieu cuoc goi KHONG bi dut khi
 * doi trang (AppShell remount moi trang, khong dung duoc cho viec nay) va ve giao dien cuoc goi (2026-11-16). Cuoc goi DEN la
 * hop thoai chan man hinh (can tra loi ngay); cuoc goi DANG GOI/DANG NOI la the noi goc phai, khong chan thao tac tren trang.
 * Giao dien lam lai cung ngay (yeu cau nguoi dung lam dep): nen teal dam, vong song quanh anh dai dien chi khi dang cho, hieu
 * ung hien vao 1 lan; giam chuyen dong thi tat ca hai (index.css).
 */
export function CallHost() {
  const accessToken = useAuthStore((state) => state.session?.accessToken)
  const phase = useCallStore((state) => state.phase)
  const peerName = useCallStore((state) => state.peerName)
  const muted = useCallStore((state) => state.muted)
  const answeredAt = useCallStore((state) => state.answeredAt)
  const ringing = useCallStore((state) => state.ringing)

  useEffect(() => {
    if (!accessToken) return undefined
    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 4000,
    })
    client.onConnect = () => {
      client.subscribe('/user/queue/call', (frame) => handleCallPush(JSON.parse(frame.body) as CallPushMessage))
    }
    client.activate()
    return () => {
      void client.deactivate()
    }
  }, [accessToken])

  // Dang xuat/het phien giua cuoc goi thi ket thuc cuoc goi (khong con quyen gui tin bao hieu).
  useEffect(() => {
    if (!accessToken && useCallStore.getState().phase !== 'idle') hangUp()
  }, [accessToken])

  if (phase === 'idle') return null

  const status = statusText(phase, ringing)

  if (phase === 'incoming') {
    return (
      <DialogViewport>
        <div
          role="dialog" aria-modal="true" aria-label={`Cuộc gọi đến từ ${peerName}`}
          style={{
            position: 'absolute', inset: 0, background: 'rgba(4,37,34,.55)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: 'var(--sp-4)',
          }}
        >
          <div
            className="tc-call-enter"
            style={{
              ...DARK_SURFACE, width: '100%', maxWidth: 380, borderRadius: 'var(--r-xl)',
              padding: 'var(--sp-8) var(--sp-6) var(--sp-6)', display: 'flex', flexDirection: 'column',
              alignItems: 'center', gap: 'var(--sp-3)', textAlign: 'center',
            }}
          >
            <span className="flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--teal-200)' }}>
              <Icon name="shield-check" size={16} />
              Cuộc gọi qua TaskConnect
            </span>
            <div style={{ margin: 'var(--sp-8) 0 var(--sp-4)' }}>
              <CallAvatar name={peerName} size={104} waiting />
            </div>
            <h2 style={{ margin: 0, fontSize: 'var(--fs-h2)', color: 'var(--text-on-brand)' }}>{peerName}</h2>
            <p style={{ margin: 0, color: 'var(--teal-200)' }}>{status}</p>
            <div className="flex gap-3" style={{ width: '100%', marginTop: 'var(--sp-6)' }}>
              <div style={{ flex: 1 }}>
                <Button block variant="danger" icon="phone-off" onClick={rejectCall}>Từ chối</Button>
              </div>
              <div style={{ flex: 1 }}>
                <Button block icon="phone" onClick={() => void acceptCall()}>Nghe</Button>
              </div>
            </div>
          </div>
        </div>
      </DialogViewport>
    )
  }

  const waiting = phase !== 'active'
  return (
    <div
      role="status"
      className="tc-call-enter"
      style={{
        ...DARK_SURFACE, position: 'fixed', right: 'var(--sp-4)', bottom: 'var(--sp-4)', zIndex: 45, width: 320,
        borderRadius: 'var(--r-xl)', padding: 'var(--sp-5)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)',
      }}
    >
      <div className="flex items-center gap-4">
        <CallAvatar name={peerName} size={52} waiting={waiting} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-body)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {peerName}
          </div>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--teal-200)' }}>
            {status ?? (answeredAt != null ? <CallTimer answeredAt={answeredAt} /> : 'Đang nói chuyện')}
          </div>
          {phase === 'active' && (
            <div className="flex items-center gap-2" style={{ fontSize: 'var(--fs-xs)', color: 'var(--teal-100)', marginTop: 2 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--teal-300)', display: 'inline-block' }} />
              {muted ? 'Micro của bạn đang tắt' : 'Đã kết nối'}
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-3">
        {phase !== 'outgoing' && (
          <div style={{ flex: 1 }}>
            <Button block variant="secondary" size="sm" icon={muted ? 'mic-off' : 'mic'} onClick={toggleMute}>
              {muted ? 'Bật mic' : 'Tắt mic'}
            </Button>
          </div>
        )}
        <div style={{ flex: 1 }}>
          <Button block variant="danger" size="sm" icon="phone-off" onClick={hangUp}>
            {phase === 'outgoing' ? 'Hủy' : 'Kết thúc'}
          </Button>
        </div>
      </div>
    </div>
  )
}

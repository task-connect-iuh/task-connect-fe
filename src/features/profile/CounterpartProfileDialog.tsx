import { useEffect, useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { PosterProfileDialog } from './PosterProfileDialog.tsx'
import { PublicProfileView } from './PublicProfileView.tsx'
import { getReputationOf, getTaskerPerformanceOf } from '../../api/reviews.ts'
import type { MyReputationResponse, TaskerPerformance } from '../../api/reviews.ts'
import { getPublicProfile } from '../../api/users.ts'
import type { PublicProfileResponse } from '../../api/users.ts'
import { ApiError } from '../../api/client.ts'
import { useLockBodyScroll } from '../../utils/useLockBodyScroll.ts'

/**
 * Hop thoai ho so cong khai cua Tasker khi Poster bam avatar Tasker o khung chat (2026-11-11): tai ho so cong khai + diem
 * uy tin + chi so hieu suat roi hien PublicProfileView role "tasker". Doi xung voi PosterProfileDialog; mo hop thoai la 1
 * luot xem ho so (backend dem khi goi GET /users/{id}). Chi hien ho so cong khai - do khop voi cong viec nam o thanh "N% khop
 * ky nang" tren the ung vien (TaskerFitBar), khong nam o day.
 */
function TaskerProfileDialog({ taskerId, onClose }: { taskerId: string, onClose: () => void }) {
  useLockBodyScroll(true)
  const [profile, setProfile] = useState<PublicProfileResponse | null>(null)
  const [reputation, setReputation] = useState<MyReputationResponse | null>(null)
  const [performance, setPerformance] = useState<TaskerPerformance | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getPublicProfile(taskerId)
      .then((response) => { if (!cancelled) setProfile(response) })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError && err.code === 'USR-404-PROFILE_NOT_FOUND'
          ? 'Người nhận việc này chưa tạo hồ sơ.'
          : err instanceof ApiError ? err.message : 'Không tải được hồ sơ. Kiểm tra mạng rồi thử lại.')
      })
    getReputationOf(taskerId).then((r) => { if (!cancelled) setReputation(r) }).catch(() => {})
    getTaskerPerformanceOf(taskerId).then((p) => { if (!cancelled) setPerformance(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [taskerId])

  return (
    <DialogViewport>
      <Dialog title="Hồ sơ người nhận việc" onClose={onClose} style={{ maxWidth: 640 }}>
        {error && <Alert tone="danger" title="Không xem được hồ sơ">{error}</Alert>}
        {!error && !profile && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải hồ sơ…</span>}
        {profile && <PublicProfileView profile={profile} role="tasker" reputation={reputation?.asTasker} performance={performance} />}
      </Dialog>
    </DialogViewport>
  )
}

interface CounterpartAvatarButtonProps {
  /** Ma tai khoan doi phuong; null/undefined = chua biet, avatar hien binh thuong va khong bam duoc. */
  accountId: string | null | undefined
  /** Vai cua NGUOI DANG XEM trong cuoc tro chuyen (ChatInboxItemResponse.viewerRole): TASKER thi doi phuong la Poster va nguoc lai. */
  viewerRole: string | null | undefined
  name: string
  src?: string
  size: number
  /** Hien huy hieu "da xac minh" tren avatar (vd the Tasker goi y co kycStatus VERIFIED); mac dinh khong hien. */
  verified?: boolean
}

/**
 * Avatar doi phuong bam duoc o khung chat (2026-11-11): Tasker bam -> ho so cong khai cua Poster, Poster bam -> ho so cong
 * khai cua Tasker. Chua biet accountId hoac vai thi chi la Avatar tinh.
 */
export function CounterpartAvatarButton({ accountId, viewerRole, name, src, size, verified }: CounterpartAvatarButtonProps) {
  const [open, setOpen] = useState(false)
  if (!accountId || (viewerRole !== 'TASKER' && viewerRole !== 'POSTER')) return <Avatar name={name} src={src} size={size} verified={verified} />
  return (
    <>
      <button
        className="tc-press"
        type="button"
        onClick={() => setOpen(true)}
        title="Xem hồ sơ"
        aria-label={`Xem hồ sơ của ${name}`}
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', borderRadius: '50%', flex: '0 0 auto' }}
      >
        <Avatar name={name} src={src} size={size} verified={verified} />
      </button>
      {open && (viewerRole === 'TASKER'
        ? <PosterProfileDialog posterId={accountId} onClose={() => setOpen(false)} />
        : <TaskerProfileDialog taskerId={accountId} onClose={() => setOpen(false)} />)}
    </>
  )
}

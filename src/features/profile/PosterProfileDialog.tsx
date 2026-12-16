import { useEffect, useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { PublicProfileView } from './PublicProfileView.tsx'
import { getPosterPerformanceOf, getReputationOf } from '../../api/reviews.ts'
import type { MyReputationResponse, PosterPerformance } from '../../api/reviews.ts'
import { getPublicProfile } from '../../api/users.ts'
import type { PublicProfileResponse } from '../../api/users.ts'
import { ApiError } from '../../api/client.ts'
import { useLockBodyScroll } from '../../utils/useLockBodyScroll.ts'

interface PosterProfileDialogProps {
  posterId: string
  onClose: () => void
}

/**
 * Hop thoai ho so cong khai cua Poster khi Tasker bam avatar Poster (2026-11-11): tai ho so cong khai + diem uy tin + so
 * viec hoan tat roi hien bang PublicProfileView role "poster". Mo hop thoai la 1 luot xem ho so (backend dem khi goi
 * GET /users/{id}, xem ProfileViewService). Diem/so viec tai that bai thi chi bo phan do, ho so van hien.
 */
export function PosterProfileDialog({ posterId, onClose }: PosterProfileDialogProps) {
  useLockBodyScroll(true)
  const [profile, setProfile] = useState<PublicProfileResponse | null>(null)
  const [reputation, setReputation] = useState<MyReputationResponse | null>(null)
  const [performance, setPerformance] = useState<PosterPerformance | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getPublicProfile(posterId)
      .then((response) => { if (!cancelled) setProfile(response) })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError && err.code === 'USR-404-PROFILE_NOT_FOUND'
          ? 'Người đăng việc này chưa tạo hồ sơ.'
          : err instanceof ApiError ? err.message : 'Không tải được hồ sơ. Kiểm tra mạng rồi thử lại.')
      })
    getReputationOf(posterId).then((r) => { if (!cancelled) setReputation(r) }).catch(() => {})
    getPosterPerformanceOf(posterId).then((p) => { if (!cancelled) setPerformance(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [posterId])

  return (
    <DialogViewport>
      <Dialog title="Hồ sơ người đăng việc" onClose={onClose} style={{ maxWidth: 640 }}>
        {error && <Alert tone="danger" title="Không xem được hồ sơ">{error}</Alert>}
        {!error && !profile && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải hồ sơ…</span>}
        {profile && (
          <PublicProfileView profile={profile} role="poster" reputation={reputation?.asPoster} posterPerformance={performance} />
        )}
      </Dialog>
    </DialogViewport>
  )
}

interface ProfileAvatarButtonProps {
  /** Ma tai khoan Poster; null/undefined = chua biet, avatar hien binh thuong va khong bam duoc. */
  accountId: string | null | undefined
  name: string
  src?: string
  size: number
}

/**
 * Avatar Poster bam duoc (2026-11-11): bam vao mo PosterProfileDialog. Dung o moi man phia Tasker co avatar Poster.
 * Khong co accountId thi chi la Avatar tinh.
 */
export function PosterAvatarButton({ accountId, name, src, size }: ProfileAvatarButtonProps) {
  const [open, setOpen] = useState(false)
  if (!accountId) return <Avatar name={name} src={src} size={size} />
  return (
    <>
      <button
        className="tc-press"
        type="button"
        onClick={() => setOpen(true)}
        title="Xem hồ sơ người đăng việc"
        aria-label={`Xem hồ sơ của ${name}`}
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', borderRadius: '50%', flex: '0 0 auto' }}
      >
        <Avatar name={name} src={src} size={size} />
      </button>
      {open && <PosterProfileDialog posterId={accountId} onClose={() => setOpen(false)} />}
    </>
  )
}

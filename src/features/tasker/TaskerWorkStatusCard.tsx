import { useEffect, useState } from 'react'
import { Card } from '@ds/components/core/Card'
import { Switch } from '@ds/components/forms/Switch'
import { ApiError } from '../../api/client.ts'
import { getMyProfile, updateMyWorkStatus } from '../../api/users.ts'
import type { ProfileResponse } from '../../api/users.ts'
import { useToastStore } from '../../stores/useToastStore.ts'

interface TaskerWorkStatusCardProps {
  /** Ho so da tai san (trang Ho so) - bo trong thi the tu tai /users/me (trang Tong quan). */
  profile?: ProfileResponse | null
  /** Goi khi doi trang thai thanh cong, de trang cha cap nhat ho so cua no (trang Ho so). */
  onProfileUpdated?: (next: ProfileResponse) => void
}

/**
 * The "Trang thai nhan viec" cua Tasker (2026-11-15, V115): 2 cong tac that - "Dang nhan viec moi" (tat thi van xem duoc
 * feed nhung khong xuat hien trong goi y cho Poster va khong nhan thong bao viec gap) va "Nhan viec gap" (nhan thong bao
 * khi co viec gap phu hop nhom dich vu da xac minh; chi bat duoc khi dang nhan viec moi). Dung o cot phai trang Tong quan
 * va trang Ho so cua Tasker. Tat "Dang nhan viec moi" thi tu tat luon "Nhan viec gap" (BE tu choi to hop nguoc lai).
 */
export function TaskerWorkStatusCard({ profile: profileProp, onProfileUpdated }: TaskerWorkStatusCardProps) {
  const [fetched, setFetched] = useState<ProfileResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const profile = profileProp ?? fetched

  useEffect(() => {
    if (profileProp !== undefined) return
    let cancelled = false
    getMyProfile().then((p) => { if (!cancelled) setFetched(p) }).catch(() => { /* chua co ho so: the an cho den khi co */ })
    return () => { cancelled = true }
  }, [profileProp])

  if (!profile) return null

  const save = (acceptingNewJobs: boolean, acceptsUrgentJobs: boolean) => {
    setBusy(true)
    updateMyWorkStatus({ acceptingNewJobs, acceptsUrgentJobs })
      .then((next) => {
        setFetched(next)
        onProfileUpdated?.(next)
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không lưu được trạng thái nhận việc, thử lại sau.'))
      .finally(() => setBusy(false))
  }

  return (
    <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      <div className="tc-label">Trạng thái nhận việc</div>

      <div className="flex flex-col gap-2">
        <Switch
          checked={profile.acceptingNewJobs}
          disabled={busy}
          onChange={(e) => save(e.target.checked, e.target.checked ? profile.acceptsUrgentJobs : false)}
          label="Đang nhận việc mới"
        />
        <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          Tắt đi thì bạn vẫn xem được feed, nhưng sẽ không xuất hiện trong danh sách gợi ý cho người đăng việc.
        </span>
      </div>

      <div className="flex flex-col gap-2" style={{ paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
        <Switch
          checked={profile.acceptsUrgentJobs}
          disabled={busy || !profile.acceptingNewJobs}
          onChange={(e) => save(profile.acceptingNewJobs, e.target.checked)}
          label="Nhận việc gấp"
        />
        <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {profile.acceptingNewJobs
            ? 'Nhận thông báo khi có việc cần làm trong ngày hoặc trong vài giờ tới, đúng nhóm dịch vụ bạn đã được xác minh. Phí giống việc bình thường.'
            : 'Cần bật "Đang nhận việc mới" trước khi bật "Nhận việc gấp".'}
        </span>
      </div>
    </Card>
  )
}

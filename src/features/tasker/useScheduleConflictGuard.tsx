import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { getScheduleConflicts } from '../../api/tasks.ts'
import type { ScheduleConflict } from '../../api/tasks.ts'

/**
 * Hanh dong dang duoc canh bao: 'apply' = ung tuyen (thang hoac tu don hoi them), 'reconfirm' = bam "Van nhan
 * viec" sau khi Poster doi gio (TIME_CHANGED_NEEDS_RECONFIRM). Chi doi chu hien thi, logic giong nhau.
 */
export type ScheduleGuardKind = 'apply' | 'reconfirm'

/** Chu hien thi theo tung hanh dong canh bao. */
const GUARD_COPY: Record<ScheduleGuardKind, { title: string; subtitle: string; confirmLabel: string }> = {
  apply: {
    title: 'Việc này trùng giờ với việc bạn đã nhận',
    subtitle: 'Bạn vẫn có thể ứng tuyển và trao đổi thêm với người đăng việc để điều chỉnh thời gian. Nếu đến lúc được chọn mà vẫn trùng giờ, hệ thống sẽ không giao được việc này cho bạn.',
    confirmLabel: 'Vẫn ứng tuyển',
  },
  reconfirm: {
    title: 'Việc này trùng giờ với việc bạn đã nhận',
    subtitle: 'Bạn vẫn có thể giữ ứng tuyển và trao đổi thêm với người đăng việc để điều chỉnh thời gian. Nếu đến lúc được chọn mà vẫn trùng giờ, hệ thống sẽ không giao được việc này cho bạn.',
    confirmLabel: 'Vẫn nhận việc',
  },
}

/** Mot lan cho dang cho Tasker quyet dinh: danh sach viec trung, hanh dong se chay neu ho van tiep tuc, va loai canh bao. */
interface PendingGuard {
  conflicts: ScheduleConflict[]
  proceed: () => void
  kind: ScheduleGuardKind
}

/** Dinh dang gio hen cua viec da nhan trong dialog canh bao - cung kieu voi formatDateTime o TaskerJobsPage. */
function formatScheduledAt(iso: string) {
  return new Date(iso).toLocaleString('vi-VN')
}

/**
 * Canh bao MEM truoc khi Tasker ung tuyen (2026-11-05, quyet dinh nguoi dung): neu viec dang xem co
 * gio hen trung voi 1 viec Tasker da nhan thi hien dialog "van ung tuyen?" - bam tiep tuc la chay
 * {@code proceed}, Tasker tiep tuc trao doi voi Poster de chinh gio. Dung chung cho ung tuyen thang
 * (applyToTask), ung tuyen sau khi hoi them (applyFromInquiry) va "Van nhan viec" sau khi Poster doi gio
 * (reconfirmApplication, kind='reconfirm'); chan HANG nam o BE luc Poster
 * "Chon nguoi nay" (TASKER_SCHEDULE_CONFLICT), khong nam o day. Neu goi API kiem tra loi thi bo qua
 * canh bao va cho ung tuyen luon - canh bao chi la tien ich, khong duoc lam hong luong ung tuyen.
 * Tra ve {@code guard(taskId, proceed)} de bao quanh hanh dong ung tuyen va {@code dialog} can
 * render 1 lan trong trang goi.
 */
export function useScheduleConflictGuard(): {
  guard: (taskId: string, proceed: () => void, kind?: ScheduleGuardKind) => void
  dialog: ReactNode
} {
  const [pending, setPending] = useState<PendingGuard | null>(null)

  /** Kiem tra trung gio roi chay proceed ngay (khong trung/loi mang) hoac mo dialog cho Tasker quyet dinh. */
  const guard = useCallback((taskId: string, proceed: () => void, kind: ScheduleGuardKind = 'apply') => {
    getScheduleConflicts(taskId)
      .then((conflicts) => {
        if (conflicts.length === 0) proceed()
        else setPending({ conflicts, proceed, kind })
      })
      .catch(() => proceed())
  }, [])

  const close = () => setPending(null)
  const confirm = () => {
    const action = pending?.proceed
    setPending(null)
    action?.()
  }

  const copy = pending ? GUARD_COPY[pending.kind] : null
  const dialog = pending && copy && (
    <DialogViewport>
      <Dialog
        title={copy.title}
        subtitle={copy.subtitle}
        onClose={close}
        footer={(
          <>
            <Button variant="secondary" style={{ flex: 1 }} onClick={close}>Quay lại</Button>
            <Button variant="primary" style={{ flex: 1 }} onClick={confirm}>{copy.confirmLabel}</Button>
          </>
        )}
      >
        <div className="flex flex-col gap-3">
          {pending.conflicts.map((conflict) => (
            <DataRow key={conflict.taskId} label={conflict.taskTitle} value={formatScheduledAt(conflict.scheduledAt)} />
          ))}
        </div>
      </Dialog>
    </DialogViewport>
  )

  return { guard, dialog }
}

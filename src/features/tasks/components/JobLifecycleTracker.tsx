import type { CSSProperties } from 'react'
import { LifecycleTracker } from '@ds/components/marketplace/LifecycleTracker'
import type { LifecycleStep } from '@ds/components/marketplace/LifecycleTracker'

/**
 * 6 buoc vong doi cong viec hien thi cho nguoi dung (2026-11-01, yeu cau nguoi dung): bo buoc
 * "Tam giu" (tien duoc giu ngay luc "Chon nguoi nay", khong co khoang cho nao de hien no la buoc
 * dang dien ra) va thay bang "Cho xac nhan" (Tasker da bao xong, Poster chua nghiem thu - backend
 * khong co timeout nen day la 1 giai doan that, co the keo dai). "Giai ngan" doi nhan thanh
 * "Thanh toan" nhung GIU key 'released' de DS van to mau tien (amber) cho dung buoc nay.
 * Design System la thu muc CHI DOC nen khong sua DEFAULT_STEPS cua DS, ma truyen `steps` qua prop.
 * Chi so buoc: 0 Dang viec, 1 Ghep viec, 2 Dang thuc hien, 3 Cho xac nhan, 4 Thanh toan, 5 Danh gia.
 */
export const JOB_LIFECYCLE_STEPS: LifecycleStep[] = [
  { key: 'posted', label: 'Đăng việc', icon: 'file-plus-2' },
  { key: 'matched', label: 'Ghép việc', icon: 'radar' },
  { key: 'inprogress', label: 'Đang thực hiện', icon: 'hard-hat' },
  { key: 'awaiting', label: 'Chờ xác nhận', icon: 'clipboard-check' },
  { key: 'released', label: 'Thanh toán', icon: 'hand-coins' },
  { key: 'reviewed', label: 'Đánh giá', icon: 'star' },
]

interface JobLifecycleTrackerProps {
  /** Chi so buoc hien tai (0-6): nho hon = da xong, bang = dang o buoc nay, 6 = xong het ke ca "Danh gia". */
  current: number
  style?: CSSProperties
}

/** LifecycleTracker cua DS voi bo 6 nhan cua cong viec (JOB_LIFECYCLE_STEPS) thay cho DEFAULT_STEPS co "Tam giu". */
export function JobLifecycleTracker({ current, style }: JobLifecycleTrackerProps) {
  return <LifecycleTracker steps={JOB_LIFECYCLE_STEPS} current={current} style={style} />
}

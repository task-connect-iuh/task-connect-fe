import { useState } from 'react'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { TaskerFitPanel } from './TaskerFitPanel.tsx'
import type { TaskerFit } from '../../api/matching.ts'
import { useLockBodyScroll } from '../../utils/useLockBodyScroll.ts'

/** Hop thoai chi tiet do khop: "Vi sao phu hop" + "Diem can luu y" (TaskerFitPanel) cua mot Tasker voi cong viec. */
function TaskerFitDialog({ fit, taskerName, onClose }: { fit: TaskerFit, taskerName: string, onClose: () => void }) {
  useLockBodyScroll(true)
  return (
    <DialogViewport>
      <Dialog title="Độ khớp kỹ năng" subtitle={taskerName} onClose={onClose} style={{ maxWidth: 520 }}>
        <TaskerFitPanel fit={fit} />
      </Dialog>
    </DialogViewport>
  )
}

/**
 * Thanh "N% khop ky nang" tren the ung vien (2026-11-11): thanh tien do + nhan phan tram ben phai; BAM vao nhan moi mo hop thoai
 * chi tiet ly do/diem luu y (bam avatar thi chi mo ho so cong khai). fitPercent null (chua du du lieu) thi thanh rong va nhan
 * "Chua du du lieu khop ky nang", van bam duoc de xem ly do. Do khop thap (lowFit) to mau canh bao.
 */
export function TaskerFitBar({ fit, taskerName }: { fit: TaskerFit, taskerName: string }) {
  const [open, setOpen] = useState(false)
  const hasPercent = fit.fitPercent != null
  return (
    <>
      <div className="flex items-center gap-4">
        <div className="tc-progress" aria-hidden="true" style={{ flex: 1 }}>
          {hasPercent && <span style={{ width: `${fit.fitPercent}%`, ...(fit.lowFit ? { background: 'var(--clay-500)' } : {}) }} />}
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Xem vì sao phù hợp và điểm cần lưu ý"
          className="tc-link-btn tc-num"
          style={{
            background: 'none', border: 'none', padding: 0, cursor: 'pointer', flex: '0 0 auto',
            fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-black)', color: fit.lowFit || !hasPercent ? 'var(--text-muted)' : 'var(--teal-700)',
            textDecoration: 'underline', textUnderlineOffset: 3, textDecorationStyle: 'dotted',
          }}
        >
          {hasPercent ? `${fit.fitPercent}% khớp kỹ năng` : 'Chưa đủ dữ liệu khớp kỹ năng'}
        </button>
      </div>
      {open && <TaskerFitDialog fit={fit} taskerName={taskerName} onClose={() => setOpen(false)} />}
    </>
  )
}

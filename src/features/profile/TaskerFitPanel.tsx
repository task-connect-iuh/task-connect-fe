import { Icon } from '@ds/components/core/Icon'
import type { TaskerFit } from '../../api/matching.ts'

/**
 * Khoi "Do khop voi cong viec nay" tren ho so Tasker khi Poster xem (2026-11-11): phan tram do khop, ly do phu hop, diem can
 * luu y. Cung kieu hien thi voi the goi y AI (SuggestedTaskersPanel) nhung du lieu tinh theo luat o backend (khoang cach, kinh
 * nghiem, lich ranh) - khong dung AI nen cung hien duoc tren mobile. fitPercent null (chua du du lieu) chi hien diem luu y.
 */
export function TaskerFitPanel({ fit }: { fit: TaskerFit }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="tc-label">Độ khớp với công việc này</div>
        {fit.fitPercent != null && (
          <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: fit.lowFit ? 'var(--clay-500)' : 'var(--teal-700)', lineHeight: 1.2 }}>
            {fit.fitPercent}%
          </span>
        )}
      </div>

      {fit.reasons.length > 0 && (
        <div style={{ background: 'var(--success-tint)', border: 'var(--bw-hair) solid var(--teal-200)', borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
          <div className="tc-label" style={{ color: 'var(--teal-700)', marginBottom: 'var(--sp-2)' }}>Vì sao phù hợp</div>
          <ul style={{ margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {fit.reasons.map((reason, i) => (
              <li key={i} className="flex items-start gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', listStyle: 'none', lineHeight: 1.5 }}>
                <Icon name="circle-check" size={15} strokeColor="var(--success)" style={{ marginTop: 2 }} />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {fit.concerns.length > 0 && (
        <div style={{ background: 'var(--warning-tint)', border: 'var(--bw-hair) solid var(--amber-200)', borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
          <div className="tc-label" style={{ color: 'var(--amber-700)', marginBottom: 'var(--sp-2)' }}>Điểm cần lưu ý</div>
          <ul style={{ margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {fit.concerns.map((concern, i) => (
              <li key={i} className="flex items-start gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', listStyle: 'none', lineHeight: 1.5 }}>
                <Icon name="triangle-alert" size={15} strokeColor="var(--warning)" style={{ marginTop: 2 }} />
                <span>{concern}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
        Độ khớp tính theo khoảng cách, kinh nghiệm và lịch rảnh so với công việc này — không phải cam kết về chất lượng.
      </p>
    </div>
  )
}

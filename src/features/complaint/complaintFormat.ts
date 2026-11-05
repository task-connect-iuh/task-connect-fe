import type { ComplaintOutcome, ComplaintReason, ComplaintStatus } from '../../api/complaint.ts'

/** Nhan + tone hien thi cho ComplaintStatus - dung chung cho list/detail/badge. */
export const COMPLAINT_STATUS_LABEL: Record<ComplaintStatus, string> = {
  NEGOTIATING: 'Đang thương lượng',
  AGREED: 'Đã thống nhất',
  WITHDRAWN: 'Đã rút khiếu nại',
  ARBITRATION: 'Đang phân xử',
  RESOLVED: 'Admin đã kết luận',
  REJECTED: 'Khiếu nại bị từ chối',
}

export const COMPLAINT_STATUS_TONE: Record<ComplaintStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  NEGOTIATING: 'warning',
  AGREED: 'success',
  WITHDRAWN: 'neutral',
  ARBITRATION: 'danger',
  RESOLVED: 'success',
  REJECTED: 'neutral',
}

/** Khieu nai dang "mo" (chua co ket luan cuoi cung) - dung cho tab "Đang mở" va badge nav. */
export function isComplaintOpen(status: ComplaintStatus): boolean {
  return status === 'NEGOTIATING' || status === 'ARBITRATION'
}

export const COMPLAINT_REASON_LABEL: Record<ComplaintReason, string> = {
  QUALITY_NOT_MET: 'Chất lượng không đạt',
  INCOMPLETE_SCOPE: 'Làm thiếu việc',
  PROPERTY_DAMAGE: 'Làm hư hỏng tài sản',
  OTHER: 'Lý do khác',
}

export const COMPLAINT_OUTCOME_LABEL: Record<ComplaintOutcome, string> = {
  PARTIAL_REFUND: 'Hoàn một phần tiền',
  FULL_REFUND: 'Hoàn toàn bộ tiền',
  REDO_NO_REFUND: 'Làm lại, không cần hoàn tiền',
}

/**
 * Ty le Tasker tra trong 1 RefundObligation (backend ComplaintFacadeImpl.TASKER_REFUND_SHARE_PERCENT).
 * Tasker tra 92% so tien hoan, TaskConnect bu 8% con lai. Dung de: (a) hien thi "Tasker da nhan X
 * sau phi" (agreedAmount * 0.92), (b) chia tach de xuat hoan tien ("Tasker tra" = proposal * 0.92,
 * "TaskConnect hoan" = proposal * 0.08).
 */
export const TASKER_REFUND_SHARE = 0.92


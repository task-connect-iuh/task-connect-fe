import type { ComplaintOutcome, ComplaintReason, ComplaintStatus, RefundObligationStatus } from '../../api/complaint.ts'
import type { PaymentMethod } from '../../api/tasks.ts'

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

/** "yyyy-mm-dd" (input type=date) -> "dd/mm/yyyy" de ghep vao note cua de xuat lam lai. */
export function formatDateInputToVn(value: string): string {
  const [y, m, d] = value.split('-')
  return `${d}/${m}/${y}`
}

/**
 * Ty le Tasker tra trong 1 RefundObligation (backend ComplaintFacadeImpl.TASKER_REFUND_SHARE_PERCENT).
 * Tasker tra 92% so tien hoan, TaskConnect bu 8% con lai. Dung de: (a) hien thi "Tasker da nhan X
 * sau phi" (agreedAmount * 0.92), (b) chia tach de xuat hoan tien ("Tasker tra" = proposal * 0.92,
 * "TaskConnect hoan" = proposal * 0.08).
 */
export const TASKER_REFUND_SHARE = 0.92

/**
 * Chia mot khoan hoan tien giua Tasker va TaskConnect, dung lai dung logic
 * ComplaintFacadeImpl.createRefundObligation() (be) de xem truoc o FE truoc khi nghia vu hoan
 * tien thuc su duoc tao: booking FEE_ONLY_ESCROW (Poster tra tien mat truc tiep cho Tasker, chi
 * phi nen tang 8% di qua escrow/PayOS) khong co phan phi nao de TaskConnect hoan - Tasker phai tra
 * lai TOAN BO so tien hoan (taskerShare = amount, platformShare = 0). Chi booking FULL_ESCROW (ca
 * so tien booking di qua escrow) moi ap dung ty le TASKER_REFUND_SHARE 92/8. paymentMethod = null
 * (chua tai duoc thong tin booking) mac dinh coi nhu FULL_ESCROW de khong danh gia thap so tien
 * Tasker phai tra.
 */
export function splitRefundShare(amount: number, paymentMethod: PaymentMethod | null): { taskerShare: number; platformShare: number } {
  if (paymentMethod === 'FEE_ONLY_ESCROW') {
    return { taskerShare: amount, platformShare: 0 }
  }
  const taskerShare = Math.round(amount * TASKER_REFUND_SHARE)
  return { taskerShare, platformShare: amount - taskerShare }
}

/** Nhan + tone hien thi cho RefundObligationStatus - dung chung cho RefundObligationCard. */
export const REFUND_OBLIGATION_STATUS_LABEL: Record<RefundObligationStatus, string> = {
  PENDING_PAYMENT: 'Chưa trả',
  PAID: 'Đã trả phần của Tasker',
  REFUNDED_TO_POSTER: 'Đã hoàn tiền',
  OVERDUE: 'Quá hạn',
}

export const REFUND_OBLIGATION_STATUS_TONE: Record<RefundObligationStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  PENDING_PAYMENT: 'warning',
  PAID: 'info',
  REFUNDED_TO_POSTER: 'success',
  OVERDUE: 'danger',
}


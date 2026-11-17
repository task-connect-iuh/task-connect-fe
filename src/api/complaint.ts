import { apiFetch } from './client.ts'

// Khop dung vn.taskconnect.complaint.api.* (enum) va vn.taskconnect.complaint.api.dto.* (DTO).

export type ComplaintStatus = 'NEGOTIATING' | 'AGREED' | 'WITHDRAWN' | 'ARBITRATION' | 'RESOLVED' | 'REJECTED'

export type ComplaintReason = 'QUALITY_NOT_MET' | 'INCOMPLETE_SCOPE' | 'PROPERTY_DAMAGE' | 'OTHER'

/** Ket qua Poster mong muon luc mo khieu nai - khac VerdictType (ket qua THAT Admin tuyen). */
export type ComplaintOutcome = 'PARTIAL_REFUND' | 'FULL_REFUND' | 'REDO_NO_REFUND'

export type ComplaintMessageType = 'SYSTEM' | 'MESSAGE' | 'PROPOSAL' | 'EVIDENCE_REQUEST'

/** SUPERSEDED = bi thay the boi 1 PROPOSAL moi hon tu CHINH nguoi gui (chua ai accept/reject kip). */
export type ProposalStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED'

/** Ket luan Admin tuyen khi phan xu 1 khieu nai dang ARBITRATION. REQUIRE_REDO them 2026-11-09. */
export type VerdictType = 'REFUND_POSTER' | 'REJECT_COMPLAINT' | 'REQUIRE_REDO'

/** PENDING_PAYMENT -> PAID -> REFUNDED_TO_POSTER; qua dueAt ma chua PAID thi -> OVERDUE. */
export type RefundObligationStatus = 'PENDING_PAYMENT' | 'PAID' | 'REFUNDED_TO_POSTER' | 'OVERDUE'

export type AttachmentFileType = 'IMAGE' | 'VIDEO'

/** Khop vn.taskconnect.complaint.api.dto.ComplaintSummary. */
export interface ComplaintSummary {
  id: string
  bookingId: string
  posterId: string
  taskerId: string
  reason: ComplaintReason
  description: string
  requestedOutcome: ComplaintOutcome
  requestedAmount: number | null
  refundBankAccountId: string
  status: ComplaintStatus
  verdictType: VerdictType | null
  verdictRefundAmount: number | null
  verdictReason: string | null
  verdictSanctionDays: number | null
  negotiationExpiresAt: string | null
  createdAt: string
  updatedAt: string
  // Them 2026-11-09 (rework "lam lai, khong hoan tien") - xem Javadoc Complaint.reopen() ben BE.
  // isReopened=true nghia la complaint da tung mo lai 1 lan (toi da 1 lan/complaint), reworkItems
  // la danh sach hang muc can lam lai (tu de xuat Dong y hoac verdict REQUIRE_REDO).
  isReopened: boolean
  reopenedAt: string | null
  reworkFailReason: string | null
  reworkItems: string[] | null
}

/** Khop vn.taskconnect.complaint.api.dto.ComplaintMessageSummary.AttachmentSummary. */
export interface ComplaintAttachmentSummary {
  id: string
  fileUrl: string
  fileType: string
  fileSizeBytes: number
}

/** Khop vn.taskconnect.complaint.api.dto.ComplaintMessageSummary. */
export interface ComplaintMessageSummary {
  id: string
  complaintId: string
  senderAccountId: string | null
  messageType: ComplaintMessageType
  body: string | null
  proposalAmount: number | null
  proposalStatus: ProposalStatus | null
  evidenceRequestTargetUserId: string | null
  evidenceRequestDueAt: string | null
  evidenceRequestAnswered: boolean
  evidenceRequestPrivate: boolean
  attachments: ComplaintAttachmentSummary[]
  createdAt: string
  // Them 2026-11-09 (rework "lam lai, khong hoan tien") - chi co y nghia khi messageType ==
  // 'PROPOSAL'. isRedoOffer=true nghia la de xuat nay la "lam lai, khong hoan tien" (amount bi
  // bo qua), reworkItems la danh sach hang muc can lam lai kem theo de xuat.
  isRedoOffer: boolean
  reworkItems: string[] | null
}

/** Khop vn.taskconnect.complaint.api.dto.RefundObligationSummary. */
export interface RefundObligationSummary {
  id: string
  complaintId: string
  bookingId: string
  taskerId: string
  posterId: string
  totalRefundAmount: number
  taskerPaymentAmount: number
  platformContributionAmount: number
  paidAmount: number
  status: RefundObligationStatus
  dueAt: string
  checkoutUrl: string | null
  createdAt: string
  paidAt: string | null
  refundedAt: string | null
}

/** Khop vn.taskconnect.complaint.dto.response.ComplaintAttachmentUploadUrlResponse. */
export interface ComplaintAttachmentUploadUrlResponse {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

/** Poster mo 1 khieu nai moi cho 1 booking da COMPLETED - POST /complaints. */
export function fileComplaint(params: {
  bookingId: string
  reason: ComplaintReason
  description: string
  requestedOutcome: ComplaintOutcome
  requestedAmount?: number | null
  refundBankAccountId: string
}) {
  return apiFetch<ComplaintSummary>('/complaints', { method: 'POST', body: params })
}

/** Khieu nai cua 1 booking (null neu chua co) - GET /complaints/booking/{bookingId}. */
export function findComplaintByBooking(bookingId: string) {
  return apiFetch<ComplaintSummary | null>(`/complaints/booking/${bookingId}`)
}

/** Danh sach khieu nai cua chinh Poster dang goi - GET /complaints/me/as-poster. */
export function listComplaintsAsPoster() {
  return apiFetch<ComplaintSummary[]>('/complaints/me/as-poster')
}

/** Danh sach khieu nai lien quan den chinh Tasker dang goi - GET /complaints/me/as-tasker. */
export function listComplaintsAsTasker() {
  return apiFetch<ComplaintSummary[]>('/complaints/me/as-tasker')
}

/** Poster rut khieu nai - POST /complaints/{id}/withdraw. */
export function withdrawComplaint(complaintId: string) {
  return apiFetch<void>(`/complaints/${complaintId}/withdraw`, { method: 'POST' })
}

/**
 * Poster thay doi tai khoan ngan hang nhan hoan tien cua 1 khieu nai con mo - PATCH /complaints/{id}/refund-bank-account.
 * Chi cho phep khi khieu nai dang NEGOTIATING hoac ARBITRATION.
 */
export function updateComplaintRefundBankAccount(complaintId: string, bankAccountId: string) {
  return apiFetch<ComplaintSummary>(`/complaints/${complaintId}/refund-bank-account`, {
    method: 'PATCH',
    body: { bankAccountId },
  })
}

/** Gui 1 tin nhan van ban tu do (kem chung cu da upload) - POST /complaints/{id}/messages. */
export function sendComplaintMessage(complaintId: string, body: string, attachmentFileUrls?: string[]) {
  return apiFetch<ComplaintMessageSummary>(`/complaints/${complaintId}/messages`, {
    method: 'POST',
    body: { body, attachmentFileUrls: attachmentFileUrls ?? [] },
  })
}

/** Toan bo luong tin nhan cua 1 khieu nai, cu nhat truoc - GET /complaints/{id}/messages. */
export function listComplaintMessages(complaintId: string) {
  return apiFetch<ComplaintMessageSummary[]>(`/complaints/${complaintId}/messages`)
}

/**
 * Poster/Tasker gui de xuat so tien hoan, HOAC de xuat "lam lai, khong hoan tien"
 * (isRedoOffer=true, 2026-11-09) - khi do amount bi bo qua (ep 0), reworkItems bat buoc khong
 * rong - POST /complaints/{id}/proposals.
 */
export function sendComplaintProposal(
  complaintId: string,
  amount: number,
  note?: string,
  isRedoOffer = false,
  reworkItems?: string[],
) {
  return apiFetch<ComplaintMessageSummary>(`/complaints/${complaintId}/proposals`, {
    method: 'POST',
    body: { amount, note, isRedoOffer, reworkItems: reworkItems ?? [] },
  })
}

/** Ben kia chap nhan 1 de xuat - POST /complaints/{id}/proposals/{messageId}/accept. */
export function acceptComplaintProposal(complaintId: string, messageId: string) {
  return apiFetch<ComplaintSummary>(`/complaints/${complaintId}/proposals/${messageId}/accept`, { method: 'POST' })
}

/** Ben kia tu choi 1 de xuat - POST /complaints/{id}/proposals/{messageId}/reject. */
export function rejectComplaintProposal(complaintId: string, messageId: string) {
  return apiFetch<void>(`/complaints/${complaintId}/proposals/${messageId}/reject`, { method: 'POST' })
}

/** Poster/Tasker chu dong "Moi Admin phan xu ngay" - POST /complaints/{id}/request-arbitration. */
export function requestArbitration(complaintId: string) {
  return apiFetch<ComplaintSummary>(`/complaints/${complaintId}/request-arbitration`, { method: 'POST' })
}

/** Tasker lay/khoi tao link PayOS thanh toan 92% nghia vu hoan tien - POST /complaints/{id}/refund-checkout-link. */
export function requestRefundCheckoutLink(complaintId: string) {
  return apiFetch<RefundObligationSummary>(`/complaints/${complaintId}/refund-checkout-link`, { method: 'POST' })
}

/** Nghia vu hoan tien cua 1 khieu nai, null neu chua co - GET /complaints/{id}/refund-obligation. */
export function findRefundObligation(complaintId: string) {
  return apiFetch<RefundObligationSummary | null>(`/complaints/${complaintId}/refund-obligation`)
}

/**
 * Xin 1 presigned PUT URL de tu tai len 1 tep chung cu (anh/video) cho khieu nai -
 * POST /complaints/{id}/attachments/upload-url. Client phai PUT truc tiep len S3 bang
 * uploadUrl tra ve (header Content-Type dung contentType da gui), roi gui lai objectKey
 * trong attachmentFileUrls cua sendComplaintMessage()/fileComplaint() (qua message dau tien).
 */
export function createComplaintAttachmentUploadUrl(complaintId: string, contentType: string, fileType: AttachmentFileType) {
  return apiFetch<ComplaintAttachmentUploadUrlResponse>(`/complaints/${complaintId}/attachments/upload-url`, {
    method: 'POST',
    body: { contentType, fileType },
  })
}

/** Upload 1 file truc tiep len S3 bang presigned PUT URL - khong di qua backend. */
export async function uploadComplaintAttachment(uploadUrl: string, file: File) {
  const response = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
  if (!response.ok) {
    throw new Error(`Tai tep len that bai (HTTP ${response.status}).`)
  }
}

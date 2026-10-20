import { apiFetch } from './client.ts'

// Khop vn.taskconnect.review.api.ReviewVisibilityStatus - HIDDEN cho toi khi CA HAI ben cung
// gui, luc do chuyen PUBLISHED dong thoi (khong co quy trinh kiem duyet/tu cong khai sau 14
// ngay nhu dac ta goc, xem docs/PROGRESS-REVIEW-MODULE.md).
export type ReviewVisibilityStatus = 'HIDDEN' | 'PUBLISHED'

/** Khop vn.taskconnect.review.api.dto.ReviewView.java. */
export interface ReviewResponse {
  id: string
  applicationId: string
  reviewerId: string
  revieweeId: string
  score: number
  comment: string | null
  // Tag nhanh da chon luc gui (vd "Đúng giờ") - rong neu khong chon tag nao hoac danh gia gui
  // truoc V65 (du lieu cu van gop trong comment, khong hoi to - xem ReviewFacadeImpl.toView()).
  tags: string[]
  visibilityStatus: ReviewVisibilityStatus
  createdAt: string
}

/** Khop vn.taskconnect.review.api.dto.ReviewPairView.java - mine luon thay duoc, theirs chi khac null khi da PUBLISHED. */
export interface ReviewPairResponse {
  mine: ReviewResponse | null
  theirs: ReviewResponse | null
}

/** Gui 1 danh gia cho application nay - chi goi duoc khi booking da COMPLETED, moi nguoi gui toi da 1 lan. */
export function submitReview(applicationId: string, score: number, comment: string | undefined, tags: string[]) {
  return apiFetch<ReviewResponse>(`/tasks/applications/${applicationId}/reviews`, {
    method: 'POST',
    body: { score, comment, tags },
  })
}

/** Cap danh gia cua application nay tu goc nhin tai khoan dang goi. */
export function getReviews(applicationId: string) {
  return apiFetch<ReviewPairResponse>(`/tasks/applications/${applicationId}/reviews`)
}

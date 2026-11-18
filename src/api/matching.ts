import { apiFetch } from './client.ts'
import type { KycStatus } from './users.ts'

// Khop dung DTO cua module Matching (backend) - vn.taskconnect.matching.api. Tu 2026-11-16
// (quyet dinh nguoi dung, hop nhat luong moi) module nay CHI con mot viec duy nhat: AI goi y
// Tasker cho 1 cong viec. Phan "Poster moi Tasker" truoc day nam o day (matching_tasker_invites,
// POST /tasks/{id}/invites) da bi xoa het ca FE lan BE - loi moi gio la mot dong
// task_applications status INVITED, goi qua inviteTasker()/acceptInvite()/declineInvite()/
// revokeInvite() trong api/tasks.ts. Xem docs/PROGRESS-AI-MATCHING-MODULE.md muc "Hop nhat luong moi".

// Khop SuggestedTaskerResponse.java - toi da 10 Tasker phu hop nhat cho 1 Task, backend DA sap
// xep tot->kem san. FE PHAI giu nguyen thu tu tra ve, khong tu sap xep lai, khong cat bot con 3.
export interface SuggestedTaskerResponse {
  taskerId: string
  fullName: string
  avatarUrl: string | null
  kycStatus: KycStatus
  // 0-100, do AI/service Matching tinh toan tu du lieu lich su that.
  confidence: number
  // Diem co loi cho Tasker nay (vi du: lich ranh khop, gan, gia hop ly) - tieng Viet, hien
  // thanh danh sach RIENG voi concerns (yeu cau nguoi dung: khong duoc gop chung 1 danh sach).
  reasons: string[]
  // Diem bat loi/rui ro (vi du: cach xa, gia cao hon du kien) - co the rong neu khong co gi dang luu y.
  concerns: string[]
  // true khi confidence duoi nguong cau hinh o backend (admin.system_parameters) - FE chi
  // hien thi canh bao, khong tu tinh lai nguong nay.
  lowConfidence: boolean
  distanceKm: number
  completedJobsNearby: number
}

/**
 * Poster xem danh sach Tasker AI goi y cho 1 cong viec cua chinh minh (UC09).
 * @param expand true khi Poster bam "Xem thêm" (SuggestedTaskersPanel.tsx) - backend mo rong
 *               pham vi tim kiem (bo qua ban kinh tu khai cua Tasker) va tra toi da 20 thay vi 10.
 */
export function getSuggestedTaskers(taskId: string, expand = false) {
  return apiFetch<SuggestedTaskerResponse[]>(`/tasks/${taskId}/suggested-taskers${expand ? '?expand=true' : ''}`)
}

/** Khop TaskerFitResponse.java - do khop cua MOT Tasker voi cong viec (tinh theo luat, khong dung AI); fitPercent null = chua du du lieu. */
export interface TaskerFit {
  taskerId: string
  fitPercent: number | null
  lowFit: boolean
  reasons: string[]
  concerns: string[]
  distanceKm: number | null
}

/** GET /tasks/{taskId}/taskers/fit?taskerIds=... - do khop cua nhieu Tasker voi viec cua Poster trong MOT lan goi (thanh "N% khop ky nang" tren the ung vien). */
export function getTaskerFits(taskId: string, taskerIds: string[]) {
  return apiFetch<TaskerFit[]>(`/tasks/${taskId}/taskers/fit?taskerIds=${taskerIds.join(',')}`)
}

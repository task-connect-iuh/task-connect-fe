import { apiFetch } from './client.ts'
import type { SuppliesStatus } from './tasks.ts'

// Khop dung vn.taskconnect.task.dto.response.PublicTaskItemResponse (che do khach, 2026-11-12). CO CHU Y khong co
// dia chi/toa do/Poster/anh - quyet dinh an vi tri va Poster voi khach; dung TaskFeedItemResponse (api/tasks.ts) cho Tasker da dang nhap.
export interface PublicTaskItem {
  id: string
  categoryId: string
  categoryName: string
  title: string
  description: string
  suppliesStatus: SuppliesStatus
  budgetAmount: number | null
  scheduledAt: string | null
  createdAt: string
}

/** Danh sach viec dang mo cho khach chua dang nhap (toi da 30 viec moi nhat, BE gioi han) - GET /public/tasks, khong can token. */
export function listPublicTasks(params: { categoryId?: string; keyword?: string } = {}) {
  const search = new URLSearchParams()
  if (params.categoryId) search.set('categoryId', params.categoryId)
  if (params.keyword) search.set('keyword', params.keyword)
  const qs = search.toString()
  return apiFetch<PublicTaskItem[]>(`/public/tasks${qs ? `?${qs}` : ''}`)
}

/** Chi tiet 1 viec dang mo cho khach - GET /public/tasks/{id}; viec khong con mo hoac khong ton tai tra loi TSK-404-TASK_NOT_FOUND. */
export function getPublicTask(taskId: string) {
  return apiFetch<PublicTaskItem>(`/public/tasks/${taskId}`)
}

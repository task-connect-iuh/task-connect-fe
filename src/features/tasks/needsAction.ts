import type { MyApplicationResponse, TaskResponse } from '../../api/tasks.ts'

/**
 * Viec nay co dang "can Poster xu ly" hay khong - nguon logic duy nhat, dung chung boi
 * MyTasksPage.tsx (tab/the thong ke "Cần bạn xử lý") va AppShell.tsx (badge nav "Việc của tôi").
 * Tach rieng file nay (khong de AppShell.tsx import thang tu MyTasksPage.tsx/TaskerJobsPage.tsx)
 * de tranh import vong (2 trang do deu tu import AppShell.tsx).
 */
export function posterNeedsAction(t: TaskResponse): boolean {
  return (t.status === 'OPEN' && (t.pendingApplicantCount > 0 || t.pendingPriceProposalCount > 0))
    || (t.status === 'ASSIGNED' && t.needsPosterAction)
}

/**
 * So don "can Tasker xu ly" (xac nhan lai gio hoac tra loi mot kenh chat dang needsResponse) -
 * nguon logic duy nhat, dung chung boi TaskerJobsPage.tsx (tab "Cần bạn xử lý") va AppShell.tsx
 * (badge nav "Việc của tôi").
 */
export function taskerNeedsActionCount(applications: MyApplicationResponse[], needsResponseIds: Set<string>): number {
  const pendingReconfirm = applications.filter((a) => (a.status === 'TIME_CHANGED_NEEDS_RECONFIRM' || a.status === 'NEEDS_RECONFIRM') && a.taskStatus === 'OPEN')
  const accepted = applications.filter((a) => a.status === 'ACCEPTED' || a.hasBooking)
  const acceptedNeedsAction = accepted.filter((a) => needsResponseIds.has(a.applicationId))
  return pendingReconfirm.length + acceptedNeedsAction.length
}

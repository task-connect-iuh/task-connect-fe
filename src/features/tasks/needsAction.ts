import type { MyApplicationResponse, MyPlatformFeeObligation, TaskResponse } from '../../api/tasks.ts'

/**
 * Viec nay co dang "can Poster xu ly" hay khong - nguon logic duy nhat, dung chung boi
 * MyTasksPage.tsx (tab/the thong ke "Cần bạn xử lý"), OverviewPage.tsx va AppShell.tsx (badge nav
 * "Việc của tôi"). Viec da giao (ASSIGNED): needsPosterAction do BE tinh tu 3 ly do cu the (cho
 * nghiem thu, chi phi phat sinh cho duyet, Tasker de xuat doi gio) - xem TaskResponse.java; tin
 * nhan chat thuong KHONG tinh (yeu cau nguoi dung 2026-10-27).
 * Tach rieng file nay (khong de AppShell.tsx import thang tu MyTasksPage.tsx/TaskerJobsPage.tsx)
 * de tranh import vong (2 trang do deu tu import AppShell.tsx).
 */
export function posterNeedsAction(t: TaskResponse): boolean {
  return (t.status === 'OPEN' && (t.pendingApplicantCount > 0 || t.pendingPriceProposalCount > 0))
    || (t.status === 'ASSIGNED' && t.needsPosterAction)
}

/** Don Tasker DA nhan ma Poster vua de xuat doi gio lam viec, Tasker chua tra loi. */
export function taskerAcceptedNeedsAction(a: MyApplicationResponse): boolean {
  return (a.status === 'ACCEPTED' || a.hasBooking) && a.pendingRescheduleProposedTime != null
}

/**
 * Nghia vu phi nen tang CHUA nop cua viec nay (luong "tra tien mat") - null neu khong co. Noi theo
 * taskId vi API my-platform-fee-obligations tra ve theo booking/task, khong kem applicationId; chi
 * tinh don co booking (2026-11-08, yeu cau nguoi dung: viec can nop phi thuoc "Cần bạn xử lý").
 */
export function taskerFeeObligationOf(a: MyApplicationResponse, obligations: MyPlatformFeeObligation[]): MyPlatformFeeObligation | null {
  if (!a.hasBooking) return null
  return obligations.find((o) => o.taskId === a.taskId && o.status !== 'PAID') ?? null
}

/**
 * Danh sach don "can Tasker xu ly": xac nhan lai gio moi (chua booking), tra loi de xuat doi gio cua
 * Poster tren viec da nhan, HOAC con no phi nen tang (luong tra tien mat) - nguon logic duy nhat, dung
 * chung boi TaskerJobsPage.tsx (tab "Cần bạn xử lý") va AppShell.tsx (badge nav "Việc của tôi").
 * Moi don chi xuat hien 1 lan du dong thoi vuong nhieu ly do.
 */
export function taskerNeedsActionApplications(
  applications: MyApplicationResponse[],
  obligations: MyPlatformFeeObligation[] = [],
): MyApplicationResponse[] {
  const pendingReconfirm = applications.filter((a) => (a.status === 'TIME_CHANGED_NEEDS_RECONFIRM' || a.status === 'NEEDS_RECONFIRM') && a.taskStatus === 'OPEN')
  const acceptedNeeds = applications.filter(
    (a) => (a.status === 'ACCEPTED' || a.hasBooking) && (taskerAcceptedNeedsAction(a) || taskerFeeObligationOf(a, obligations) != null),
  )
  return [...pendingReconfirm, ...acceptedNeeds]
}

export function taskerNeedsActionCount(applications: MyApplicationResponse[], obligations: MyPlatformFeeObligation[] = []): number {
  return taskerNeedsActionApplications(applications, obligations).length
}

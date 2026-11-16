// Doi du lieu Task/Application THAT thanh danh sach khoan tien (LedgerEntry) cho khoi "Thong ke"
// - quy tac suy ra xem statsModel.ts. Ngay tinh tien la ngay THAT BE tra ve (2026-10-28, yeu cau
// nguoi dung): da giai ngan -> escrowReleasedAt, cho giai ngan -> escrowHeldAt. Chi khi BE chua co
// moc (du lieu cu) moi roi ve moc gan nhat de khong bo mat khoan tien.
import type { MyApplicationResponse, TaskResponse } from '../../api/tasks.ts'
import { startOfDay } from './statsModel.ts'
import type { LedgerEntry, LedgerStatus } from './statsModel.ts'

/** Parse ISO -> Date theo ngay, null neu rong. */
function dayOrNull(iso: string | null): Date | null {
  return iso ? startOfDay(new Date(iso)) : null
}

/** COMPLETED/CLOSED -> da giai ngan, ASSIGNED -> dang tam giu, trang thai khac chua co tien nen null. */
function ledgerStatusFor(taskStatus: string): LedgerStatus | null {
  if (taskStatus === 'COMPLETED' || taskStatus === 'CLOSED') return 'RELEASED'
  if (taskStatus === 'ASSIGNED') return 'HELD'
  return null
}

/** Dung 1 khoan tien: date (ngay tinh vao bieu do) = ngay giai ngan neu da giai ngan, nguoc lai ngay tam giu; fallback ngay du phong khi BE chua tra moc. */
function buildEntry(id: string, title: string, category: string, amount: number, status: LedgerStatus,
  heldIso: string | null, releasedIso: string | null, fallbackIso: string): LedgerEntry {
  const heldAt = dayOrNull(heldIso)
  const releasedAt = status === 'RELEASED' ? dayOrNull(releasedIso) : null
  const date = (status === 'RELEASED' ? releasedAt ?? heldAt : heldAt) ?? startOfDay(new Date(fallbackIso))
  return { id, date, heldAt, releasedAt, title, category, amount, status }
}

/** Poster: tien ban tra = finalAmount (gia chot + phat sinh da duyet), fallback budgetAmount - bo qua viec chua co so tien. */
export function ledgerFromTasks(tasks: TaskResponse[]): LedgerEntry[] {
  const entries: LedgerEntry[] = []
  for (const task of tasks) {
    const status = ledgerStatusFor(task.status)
    const amount = task.finalAmount ?? task.budgetAmount ?? 0
    if (status == null || amount <= 0) continue
    entries.push(buildEntry(task.id, task.title, task.categoryName, amount, status, task.escrowHeldAt, task.escrowReleasedAt, task.updatedAt))
  }
  return entries
}

/** Tasker: tien thuc nhan = gia da chot (fallback ngan sach) x (1 - phi nen tang); feeRate null thi giu nguyen so tien chua tru phi. */
export function ledgerFromApplications(apps: MyApplicationResponse[], feeRate: number | null): LedgerEntry[] {
  const entries: LedgerEntry[] = []
  for (const app of apps) {
    const status = app.hasBooking ? ledgerStatusFor(app.taskStatus) : null
    const gross = app.agreedPriceAmount ?? app.taskBudgetAmount ?? 0
    if (status == null || gross <= 0) continue
    entries.push(buildEntry(
      app.taskId, app.taskTitle, app.categoryName, feeRate != null ? gross * (1 - feeRate) : gross, status,
      app.escrowHeldAt, app.escrowReleasedAt, app.respondedAt ?? app.createdAt,
    ))
  }
  return entries
}

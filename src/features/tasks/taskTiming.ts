import { useEffect, useState } from 'react'
import { getSystemParameters } from '../../api/systemParameters.ts'
import type { TaskStatus } from '../../api/tasks.ts'
import { buildScheduledAtIso, isSameMinute } from '../../utils/taskForm.ts'

// Quy tac gio hen cua viec con OPEN (2026-11-13, V114 - xem TaskExpiryService/TaskScheduleGuard ben BE):
// gio hen phai cach thoi diem hanh dong it nhat taskMinLeadMinutes; viec qua gio hen vao an han
// taskExpiryGraceHours roi tu het han. Gia tri that doc tu /system-parameters; DEFAULT_* chi la du phong
// khi chua tai duoc (khop gia tri seed V114), backend van la nguon xac nhan cuoi cung.
export interface TaskTimingParams {
  minLeadMinutes: number
  graceHours: number
  // So gio toi da tu luc dang den gio hen de viec duoc coi la viec gap (2026-11-15, V115, mac dinh 6).
  urgentWindowHours: number
  // So phut truoc gio hen ma de xuat doi gio het han va khong tao/dong y duoc nua (2026-11-16, V117, mac dinh 60).
  rescheduleLeadMinutes: number
  // So phut truoc gio hen ma Tasker moi bam duoc "Bat dau di chuyen" (2026-11-16, V119, mac dinh 180).
  startMovingLeadMinutes: number
  // Qua gio hen bao nhieu phut ma Tasker con CONFIRMED thi bi canh bao BOOKING_NO_SHOW_WARNING
  // (2026-12-17, V152, mac dinh 30); qua gio hen bao nhieu gio thi Poster huy duoc vi khong den (mac dinh 2).
  noShowWarningMinutes: number
  noShowCancelHours: number
}

const DEFAULT_PARAMS: TaskTimingParams = {
  minLeadMinutes: 180, graceHours: 24, urgentWindowHours: 6, rescheduleLeadMinutes: 60, startMovingLeadMinutes: 180,
  noShowWarningMinutes: 30, noShowCancelHours: 2,
}

// Tai 1 lan cho ca phien (cung tinh than voi cac tham so khac) - nhieu component dung chung, khong goi lai moi lan render.
let cached: TaskTimingParams | null = null
let inflight: Promise<TaskTimingParams> | null = null

function loadParams(): Promise<TaskTimingParams> {
  if (cached) return Promise.resolve(cached)
  inflight ??= getSystemParameters()
    .then((p) => {
      cached = { minLeadMinutes: p.taskMinLeadMinutes, graceHours: p.taskExpiryGraceHours, urgentWindowHours: p.taskUrgentWindowHours,
        rescheduleLeadMinutes: p.rescheduleProposalExpiryLeadMinutes,
        startMovingLeadMinutes: p.bookingStartMovingLeadMinutes,
        noShowWarningMinutes: p.bookingNoShowWarningMinutes, noShowCancelHours: p.bookingNoShowCancelHours }
      return cached
    })
    .catch(() => DEFAULT_PARAMS)
    .finally(() => { inflight = null })
  return inflight
}

/** Tham so gio hen/an han - tra gia tri du phong ngay, cap nhat khi tai xong tu /system-parameters. */
export function useTaskTimingParams(): TaskTimingParams {
  const [params, setParams] = useState<TaskTimingParams>(cached ?? DEFAULT_PARAMS)
  useEffect(() => {
    let alive = true
    loadParams().then((p) => { if (alive) setParams(p) })
    return () => { alive = false }
  }, [])
  return params
}

/** "3 giờ" khi chan gio tron, nguoc lai "N phút" - de thong bao doc tu nhien theo gia tri tham so. */
export function formatLead(minutes: number): string {
  return minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`
}

/** Viec OPEN da toi/qua gio hen (con cho het an han hoac chua duoc quet) - dung de hien nhac "da qua gio hen". */
export function isTaskOverdue(task: { status: TaskStatus; scheduledAt: string | null }, now = Date.now()): boolean {
  return task.status === 'OPEN' && task.scheduledAt != null && new Date(task.scheduledAt).getTime() <= now
}

/**
 * Gio hen 1 booking da qua chua (V152, 2026-12-17) - dung de PostAssignmentFlow.tsx quyet dinh
 * hien nut "Huỷ lịch hẹn" (sua gio het truoc gio hen, con CONFIRMED trong cua so
 * getBookingCancellationWindowHours) hay nut "Huỷ do Tasker không đến" (chi hien SAU gio hen, goi
 * cancel-no-show) - BE la nguon xac nhan cuoi cung qua 409
 * BOOKING_CANCELLATION_WINDOW_EXPIRED/BOOKING_NOT_YET_DUE_FOR_NO_SHOW, day chi la goi y hien nut.
 */
export function hasScheduledAtPassed(scheduledAtIso: string | null | undefined, now = Date.now()): boolean {
  return scheduledAtIso != null && new Date(scheduledAtIso).getTime() <= now
}

/**
 * Tasker con CONFIRMED (chua "Toi da den noi") da qua gio hen tu noShowWarningMinutes tro len chua
 * (V152, 2026-12-17) - dung de PostAssignmentFlow.tsx hien banner canh bao cho Tasker, cung mach voi
 * BOOKING_NO_SHOW_WARNING (BE tu gui job rieng, FE chi tinh lai de hien ngay ca khi chua kip nhan
 * thong bao/mat ket noi WS). Het hieu luc khi da qua ca noShowCancelHours (luc nay Poster huy duoc
 * roi, banner canh bao khong con y nghia - PostAssignmentFlow con lai se khong con render stage nay nua).
 */
export function isInNoShowWarningWindow(
  scheduledAtIso: string | null | undefined, noShowWarningMinutes: number, noShowCancelHours: number, now = Date.now(),
): boolean {
  if (scheduledAtIso == null) return false
  const scheduled = new Date(scheduledAtIso).getTime()
  return now >= scheduled + noShowWarningMinutes * 60_000 && now < scheduled + noShowCancelHours * 3600_000
}

/** Gio het an han = gio hen + graceHours (sau moc nay viec co ung vien tu EXPIRED). */
export function graceEndsAt(scheduledAtIso: string, graceHours: number): Date {
  return new Date(new Date(scheduledAtIso).getTime() + graceHours * 3600_000)
}

/** "14:30 · 15/11" theo gio dia phuong - dung trong cau nhac han (khong can thu ngay vi da kem ngay). */
function formatShortDateTime(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(date.getHours())}:${p(date.getMinutes())} · ${p(date.getDate())}/${p(date.getMonth() + 1)}`
}

/**
 * Cau nhac Poster khi viec OPEN da qua gio hen (2026-11-13), giong van trung tinh khong tao ap luc: noi ro dieu
 * dang xay ra va viec can lam (sua gio hen hoac huy). Co ung vien dang cho thi kem moc het an han - khong co
 * thi khong neu moc (BE het han ngay khi quet toi, hoac con loi moi truc tiep dang cho thi van trong an han).
 */
export function overdueNoticeText(
  task: { scheduledAt: string; pendingApplicantCount: number; inquiringApplicantCount: number; urgent?: boolean },
  graceHours: number,
): string {
  // Viec gap (2026-11-15) khong co an han: qua gio hen la tu dong hen sau toi da vai phut.
  if (task.urgent) {
    return 'Việc cần gấp đã quá giờ hẹn nên sắp tự đóng, không có thời gian ân hạn. Bạn có thể đăng lại việc này với giờ hẹn mới.'
  }
  const hasApplicants = task.pendingApplicantCount + task.inquiringApplicantCount > 0
  return hasApplicants
    ? `Đã quá giờ hẹn nên chưa thể chọn người làm. Hãy sửa giờ hẹn hoặc huỷ việc trước ${formatShortDateTime(graceEndsAt(task.scheduledAt, graceHours))}, nếu không việc sẽ tự đóng.`
    : 'Đã quá giờ hẹn nên việc không còn nhận người làm. Hãy sửa giờ hẹn hoặc huỷ việc, nếu không việc sẽ tự đóng.'
}

/**
 * Gio hen co thuoc khoang "viec gap" khong (2026-11-15, khop TaskUrgencyPolicy ben BE): cung ngay Viet Nam voi luc dang,
 * hoac cach luc dang khong qua urgentWindowHours. Viet Nam khong co gio mua he (UTC+7) nen ngay Viet Nam = ngay cua
 * (moc thoi gian + 7 gio) theo UTC - khong phu thuoc mui gio trinh duyet.
 */
export function isUrgentSchedule(scheduledAtIso: string | null | undefined, urgentWindowHours: number, now = Date.now()): boolean {
  if (!scheduledAtIso) return false
  const scheduled = new Date(scheduledAtIso).getTime()
  const vnDay = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10)
  return vnDay(scheduled) === vnDay(now) || scheduled <= now + urgentWindowHours * 3600_000
}

/** Cau bao truoc cho Poster khi gio hen da chon se bi gan nhan viec gap - dung o form dang/sua viec. */
export const URGENT_SCHEDULE_NOTE =
  'Với giờ hẹn này, việc sẽ được gắn nhãn là "Việc cần gấp" và được gửi đến các Tasker phù hợp. Nếu qua giờ hẹn mà chưa chọn được người làm, việc sẽ tự đóng ngay.'

/**
 * Moc mo khoa nut "Bat dau di chuyen" (2026-11-16, khop BookingFacadeImpl.startMoving): gio hen tru startMovingLeadMinutes.
 * Qua gio hen van bam duoc; truoc moc nay chi duoc xem truoc tuyen duong.
 */
export function isTooEarlyToStart(scheduledAtIso: string | null | undefined, startMovingLeadMinutes: number, now = Date.now()): boolean {
  return scheduledAtIso != null && now < new Date(scheduledAtIso).getTime() - startMovingLeadMinutes * 60_000
}

/** Ly do hien canh nut "Bat dau di chuyen" khi con som: noi ro gio mo khoa (hom nay / ngay mai / dd/mm) va noi van xem truoc duoc tuyen. */
export function startMovingLockedHint(scheduledAtIso: string, startMovingLeadMinutes: number): string {
  const opens = new Date(new Date(scheduledAtIso).getTime() - startMovingLeadMinutes * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const time = `${pad(opens.getHours())}:${pad(opens.getMinutes())}`
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const dateText = `${pad(opens.getDate())}/${pad(opens.getMonth() + 1)}`
  const when = opens.toDateString() === new Date().toDateString() ? `${time} hôm nay`
    : opens.toDateString() === tomorrow.toDateString() ? `${time} ngày mai (${dateText})` : `${time} ngày ${dateText}`
  return `Chưa đến giờ xuất phát, bạn chỉ bắt đầu di chuyển được từ ${when} (trước giờ hẹn ${formatLead(startMovingLeadMinutes)}). Bạn vẫn xem trước được tuyến đường.`
}

/**
 * Da qua han doi gio chua (2026-11-16, khop BookingFacadeImpl.requireRescheduleWindowOpen): bay gio da sau moc (gio hen
 * hien tai tru rescheduleLeadMinutes) thi BE khong cho tao/dong y de xuat doi gio nua - dung de vo hieu hoa nut "Doi gio".
 */
export function isRescheduleTooLate(scheduledAtIso: string | null | undefined, rescheduleLeadMinutes: number, now = Date.now()): boolean {
  return scheduledAtIso != null && now > new Date(scheduledAtIso).getTime() - rescheduleLeadMinutes * 60_000
}

/** Ly do hien canh nut "Doi gio" khi da qua han doi gio (dung chung BE: RESCHEDULE_NOT_ALLOWED). */
export const RESCHEDULE_TOO_LATE_HINT = 'Đã quá sát giờ hẹn nên không thể đổi lịch nữa.'

/** Gio hen (ISO) som hon now + minLeadMinutes - dung chan nut "Chon nguoi nay" khi gio da qua/qua sat. */
export function isScheduleTooSoon(scheduledAtIso: string | null | undefined, minLeadMinutes: number, now = Date.now()): boolean {
  return scheduledAtIso != null && new Date(scheduledAtIso).getTime() < now + minLeadMinutes * 60_000
}

/**
 * Loi cho o "Thoi gian mong muon" cua form dang/sua viec: gio moi phai cach hien tai it nhat minLeadMinutes.
 * Khong chon ngay thi khong loi (gio tuy chon). unchangedFromIso (form sua): gio khong doi so voi gia tri
 * hien tai thi bo qua, khop BE chi kiem tra khi gio THAT SU doi (sua truong khac cua viec dang qua gio van duoc).
 */
export function scheduleLeadError(
  date: string, time: string, minLeadMinutes: number, unchangedFromIso?: string | null,
): string | null {
  const iso = buildScheduledAtIso(date, time)
  if (!iso) return null
  if (unchangedFromIso && isSameMinute(iso, unchangedFromIso)) return null
  if (isScheduleTooSoon(iso, minLeadMinutes)) {
    return `Giờ hẹn phải cách hiện tại ít nhất ${formatLead(minLeadMinutes)}. Hãy chọn giờ muộn hơn.`
  }
  return null
}

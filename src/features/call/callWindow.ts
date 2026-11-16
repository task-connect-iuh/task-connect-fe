import type { BookingStatus } from '../../api/tasks.ts'
import { isTooEarlyToStart } from '../tasks/taskTiming.ts'

/**
 * Booking dang trong cua so cho phep goi thoai chua - khop BE ChatCallService.requireCallWindowOpen (2026-11-16): da xuat
 * phat/da den/dang lam thi luon mo; CONFIRMED thi chi mo tu moc (gio hen - startMovingLeadMinutes); con lai (chua co booking,
 * cho thanh toan, da bao xong, da hoan tat) thi dong. Dung de AN nut "Goi" o the danh sach viec (BE van quyet dinh cuoi).
 */
export function isCallWindowOpen(
  bookingStatus: BookingStatus | null | undefined, scheduledAtIso: string | null | undefined, startMovingLeadMinutes: number,
): boolean {
  if (bookingStatus === 'MOVING' || bookingStatus === 'ARRIVED' || bookingStatus === 'WORKING') return true
  if (bookingStatus === 'CONFIRMED') return !isTooEarlyToStart(scheduledAtIso, startMovingLeadMinutes)
  return false
}

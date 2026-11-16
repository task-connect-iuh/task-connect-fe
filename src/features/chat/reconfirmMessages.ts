// Nhan dien cac SYSTEM message "can Tasker xac nhan lai" (Poster doi gio / chot gio lan dau / tu choi de xuat gia).
// Khop theo PHAN DAU cau (khong khop nguyen van) de van nhan ra tin cu da luu trong DB khi BE doi phan duoi cau
// (sua dong bo voi ChatSystemMessages.TASK_TIME_CHANGED_NEEDS_RECONFIRM / TASK_TIME_SET_NEEDS_RECONFIRM / PRICE_REJECTED_NEEDS_RECONFIRM).

export type ReconfirmMessageKind = 'time' | 'time-set' | 'price'

const PREFIXES: ReadonlyArray<readonly [string, ReconfirmMessageKind]> = [
  ['Poster vừa đổi thời gian mong muốn.', 'time'],
  ['Poster đã chốt thời gian cho công việc này.', 'time-set'],
  ['Poster đã từ chối đề xuất giá.', 'price'],
]

/** Tra ve loai neu body la SYSTEM message "can xac nhan lai", nguoc lai null (tin "X đã từ chối đề xuất giá." tron cau khong tinh). */
export function reconfirmKindOfSystemBody(body: string | null | undefined): ReconfirmMessageKind | null {
  if (!body) return null
  for (const [prefix, kind] of PREFIXES) {
    if (body.startsWith(prefix) && body.length > prefix.length) return kind
  }
  return null
}

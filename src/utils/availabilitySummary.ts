import { DAY_SHORT_LABELS } from './dayOfWeek.ts'

interface SlotLike {
  dayOfWeek: number
  startTime: string
  endTime: string
}

/** Rut cac ngay lien tiep thanh 1 doan: [1,2,3,4,5] -> "T2-T6", [1,2] -> "T2, T3", [6] -> "T7", [1,2,3,6] -> "T2-T4, T7". */
function formatDays(days: number[]): string {
  const parts: string[] = []
  let i = 0
  while (i < days.length) {
    let j = i
    while (j + 1 < days.length && days[j + 1] === days[j] + 1) j += 1
    const run = days.slice(i, j + 1)
    if (run.length >= 3) parts.push(`${DAY_SHORT_LABELS[run[0]]}-${DAY_SHORT_LABELS[run[run.length - 1]]}`)
    else run.forEach((day) => parts.push(DAY_SHORT_LABELS[day]))
    i = j + 1
  }
  return parts.join(', ')
}

/**
 * Tom tat lich ranh trong tuan thanh danh sach dong, moi dong gom cac ngay co CUNG khung gio, vd
 * ["T2-T6 · 08:00–18:00", "T7 · 08:00–12:00"]. Mot ngay co nhieu khung gio thi moi khung la 1 dong rieng. Tra ve mang
 * rong khi chua khai bao lich nao. Dung cho muc "Lich lam viec" tren ho so cong khai.
 */
export function summarizeAvailabilityLines(slots: SlotLike[]): string[] {
  const daysByRange = new Map<string, Set<number>>()
  for (const slot of slots) {
    const range = `${slot.startTime.slice(0, 5)}–${slot.endTime.slice(0, 5)}`
    if (!daysByRange.has(range)) daysByRange.set(range, new Set())
    daysByRange.get(range)?.add(slot.dayOfWeek)
  }
  return [...daysByRange.entries()]
    .map(([range, days]) => ({ range, days: [...days].sort((a, b) => a - b) }))
    .sort((a, b) => a.days[0] - b.days[0] || a.range.localeCompare(b.range))
    .map(({ range, days }) => `${formatDays(days)} · ${range}`)
}

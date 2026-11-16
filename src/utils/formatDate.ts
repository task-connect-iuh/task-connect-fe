/** Dinh dang mot ISO datetime/date string sang dd/mm/yyyy theo locale vi-VN, dung chung cho cac man hinh Ho so ky nang. */
export function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('vi-VN')
}

/** "HH:mm · dd/MM/yyyy" gon (khop formatShortDateTime cua mobile) - dung cho han chot danh gia. */
export function formatShortDateTime(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

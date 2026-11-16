// Logic thuan (khong React) cho khoi "Thong ke" o man Tong quan - port tu mockup "TaskConnect -
// Tong quan2" (yeu cau nguoi dung 2026-10-28): thong ke theo TIEN thay vi dem viec. Module
// Payment chua co endpoint tong hop nen so tien duoc SUY RA tu Task/Application THAT (quyet dinh
// nguoi dung 2026-10-28): viec COMPLETED/CLOSED = "Da giai ngan", viec ASSIGNED = "Cho giai ngan"
// (tien dang tam giu). Khong bia so lieu - viec chua co so tien thi bo qua. Tien duoc tinh vao
// NGAY tien that su chuyen trang thai (BE tra escrowHeldAt/escrowReleasedAt): da giai ngan -> ngay
// giai ngan, cho giai ngan -> ngay tam giu. Khi 1 khoan cho duoc giai ngan no roi thang tam giu
// va vao thang giai ngan (khong cong doi).

export type LedgerStatus = 'RELEASED' | 'HELD'
export type StatsPeriod = '30d' | '6m' | '12m' | 'all' | 'custom'
export type BucketUnit = 'day' | 'week' | 'month' | 'quarter'
export type StatusFilter = 'all' | LedgerStatus

/** 1 khoan tien da/dang giao dich cua 1 viec - nguon cua bang giao dich, bieu do cot va xuat CSV. date = ngay duoc tinh vao bieu do (giai ngan -> heldAt..releasedAt, cho -> heldAt); heldAt/releasedAt la ngay that BE tra ve. */
export interface LedgerEntry {
  id: string
  date: Date
  heldAt: Date | null
  releasedAt: Date | null
  title: string
  category: string
  amount: number
  status: LedgerStatus
}

/** 1 cot cua bieu do: khoang ngay [from, to], nhan ngan tren truc va ten day du cho tooltip/tieu de. */
export interface StatsBucket {
  from: Date
  to: Date
  short: string
  name: string
}

export interface StatsQuery {
  period: StatsPeriod
  /** yyyy-mm-dd, chi dung khi period === 'custom'. */
  customFrom: string
  customTo: string
  category: string | null
  status: StatusFilter
  today: Date
}

export interface CategoryAgg { name: string; count: number; amount: number }

export interface StatsResult {
  from: Date
  to: Date
  unit: BucketUnit
  rangeText: string
  /** true khi nguoi dung chon ngay bat dau sau ngay ket thuc - model tu dao lai. */
  swapped: boolean
  buckets: StatsBucket[]
  /** Moi cot: [da giai ngan, cho giai ngan] - da ap bo loc trang thai/loai viec. */
  data: [number, number][]
  total: number
  /** Giao dich trong khoang thoi gian, da ap CA bo loc loai viec lan trang thai - moi nhat truoc. */
  rows: LedgerEntry[]
  /** Gom theo loai viec trong khoang thoi gian (khong ap bo loc loai viec/trang thai de luon thay du cac loai). */
  categories: CategoryAgg[]
  /** Tong "Da giai ngan" / "Cho giai ngan" trong khoang (da ap bo loc loai viec), cho the KPI. */
  releasedTotal: number
  heldTotal: number
}

const UNIT_LABEL: Record<BucketUnit, string> = { day: 'ngày', week: 'tuần', month: 'tháng', quarter: 'quý' }

const pad = (n: number) => String(n).padStart(2, '0')

/** Bo phan gio de so sanh theo ngay. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** dd/MM */
export const fmtDM = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
/** dd/MM/yyyy */
export const fmtDMY = (d: Date) => `${fmtDM(d)}/${d.getFullYear()}`
/** yyyy-mm-dd - dinh dang cua <input type="date"> va ten file CSV. */
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Doc yyyy-mm-dd thanh Date (gio dia phuong), null neu rong/sai. */
export function parseIsoDate(value: string): Date | null {
  const [y, m, d] = (value || '').split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

/** 1.070.000 đ - cung dinh dang voi cac the tien khac cua man Tong quan. */
export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`
}

/** Dong ghi chu ngay cu the cua 1 giao dich: "Lưu trên hệ thống 04/10/2026 · Thanh toán 28/10/2026" (chi hien moc nao da co). */
export function ledgerDateNote(t: LedgerEntry): string {
  return [t.heldAt ? `Lưu trên hệ thống ${fmtDMY(t.heldAt)}` : '', t.releasedAt ? `Thanh toán ${fmtDMY(t.releasedAt)}` : ''].filter(Boolean).join(' · ')
}

/** Ngay mac dinh cua o "Tuy chon": ca thang truoc. */
export function defaultCustomRange(today: Date): { from: string; to: string } {
  return {
    from: toIsoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
    to: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 0)),
  }
}

/** Cac nut "Chon nhanh" cua o Tuy chon, tinh theo hom nay thay vi ngay co dinh. */
export function quickRanges(today: Date): { label: string; from: string; to: string }[] {
  const y = today.getFullYear(), m = today.getMonth()
  const qStart = Math.floor(m / 3) * 3
  return [
    { label: 'Tháng này', from: toIsoDate(new Date(y, m, 1)), to: toIsoDate(today) },
    { label: 'Tháng trước', from: toIsoDate(new Date(y, m - 1, 1)), to: toIsoDate(new Date(y, m, 0)) },
    { label: 'Quý trước', from: toIsoDate(new Date(y, qStart - 3, 1)), to: toIsoDate(new Date(y, qStart, 0)) },
    { label: `Năm ${y}`, from: toIsoDate(new Date(y, 0, 1)), to: toIsoDate(today) },
  ]
}

interface ResolvedRange { from: Date; to: Date; unit: BucketUnit; swapped: boolean }

/** Doi lua chon khoang thoi gian thanh [from, to] + don vi gom cot (ngay <=31 ngay, tuan <=190 ngay, con lai thang/quy). */
function resolveRange(q: StatsQuery, ledger: LedgerEntry[]): ResolvedRange {
  const today = startOfDay(q.today)
  if (q.period === '30d') {
    const from = new Date(today); from.setDate(from.getDate() - 29)
    return { from, to: today, unit: 'day', swapped: false }
  }
  if (q.period === '6m') return { from: new Date(today.getFullYear(), today.getMonth() - 5, 1), to: today, unit: 'month', swapped: false }
  if (q.period === '12m') return { from: new Date(today.getFullYear(), today.getMonth() - 11, 1), to: today, unit: 'month', swapped: false }
  if (q.period === 'all') {
    const earliest = ledger.reduce<Date | null>((min, t) => (min == null || t.date < min ? t.date : min), null) ?? today
    const from = new Date(earliest.getFullYear(), earliest.getMonth(), 1)
    const months = (today.getFullYear() - from.getFullYear()) * 12 + today.getMonth() - from.getMonth() + 1
    return { from, to: today, unit: months > 24 ? 'quarter' : 'month', swapped: false }
  }
  let from = parseIsoDate(q.customFrom) ?? new Date(today.getFullYear(), today.getMonth() - 1, 1)
  let to = parseIsoDate(q.customTo) ?? today
  let swapped = false
  if (from > to) { [from, to] = [to, from]; swapped = true }
  if (to > today) to = today
  if (from > to) from = to
  const days = Math.round((to.getTime() - from.getTime()) / 864e5) + 1
  return { from, to, unit: days <= 31 ? 'day' : days <= 190 ? 'week' : 'month', swapped }
}

/** Mo ta khoang thoi gian cho tieu de/ghi chu: "01/05 – 05/10/2026" hoac "Tu 03/2026 – nay". */
function describeRange(period: StatsPeriod, from: Date, to: Date): string {
  if (period === 'all') return `Từ ${pad(from.getMonth() + 1)}/${from.getFullYear()} – nay`
  return from.getFullYear() === to.getFullYear() ? `${fmtDM(from)} – ${fmtDMY(to)}` : `${fmtDMY(from)} – ${fmtDMY(to)}`
}

/** Chia [from, to] thanh cac cot theo don vi; cot cuoi/dau bi cat theo from/to duoc danh dau "(tinh den dd/MM)". */
function buildBuckets(from: Date, to: Date, unit: BucketUnit): StatsBucket[] {
  const buckets: StatsBucket[] = []
  if (unit === 'day') {
    for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      buckets.push({ from: new Date(d), to: new Date(d), short: fmtDM(d), name: fmtDMY(d) })
    }
  } else if (unit === 'week') {
    for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 7)) {
      const end = new Date(d); end.setDate(end.getDate() + 6)
      const clipped = end > to ? new Date(to) : end
      buckets.push({ from: new Date(d), to: clipped, short: fmtDM(d), name: `Tuần ${fmtDM(d)} – ${fmtDMY(clipped)}` })
    }
  } else if (unit === 'quarter') {
    let d = new Date(from.getFullYear(), Math.floor(from.getMonth() / 3) * 3, 1)
    while (d <= to) {
      const end = new Date(d.getFullYear(), d.getMonth() + 3, 0)
      const label = `Q${Math.floor(d.getMonth() / 3) + 1}/${d.getFullYear()}`
      buckets.push({
        from: d < from ? new Date(from) : new Date(d),
        to: end > to ? new Date(to) : end,
        short: label,
        name: `Quý ${label.slice(1)}${end > to ? ` (đến ${fmtDM(to)})` : ''}`,
      })
      d = new Date(d.getFullYear(), d.getMonth() + 3, 1)
    }
  } else {
    let d = new Date(from.getFullYear(), from.getMonth(), 1)
    while (d <= to) {
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
      const partial = d < from || end > to
      buckets.push({
        from: d < from ? new Date(from) : new Date(d),
        to: end > to ? new Date(to) : end,
        short: `T${d.getMonth() + 1}`,
        name: `Tháng ${d.getMonth() + 1}/${d.getFullYear()}${partial ? ` (tính đến ${fmtDM(end > to ? to : end)})` : ''}`,
      })
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    }
    // Khoang qua 2 nam: them hau to nam o thang dau tien va moi thang 1 de khong nham T10 nam nay voi nam truoc.
    if (buckets.length > 0 && buckets[0].from.getFullYear() !== buckets[buckets.length - 1].from.getFullYear()) {
      buckets.forEach((b, i) => { if (i === 0 || b.from.getMonth() === 0) b.short += `/${String(b.from.getFullYear()).slice(2)}` })
    }
  }
  return buckets
}

/** Tinh toan toan bo so lieu cua khoi Thong ke cho 1 lan chon bo loc. */
export function computeStats(ledger: LedgerEntry[], q: StatsQuery): StatsResult {
  const { from, to, unit, swapped } = resolveRange(q, ledger)
  const buckets = buildBuckets(from, to, unit)
  const inRange = ledger.filter((t) => t.date >= from && t.date <= to)
  const byCategory = q.category ? inRange.filter((t) => t.category === q.category) : inRange

  const data = buckets.map((bk): [number, number] => {
    const pair: [number, number] = [0, 0]
    for (const t of byCategory) {
      if (t.date < bk.from || t.date > bk.to) continue
      if (t.status === 'RELEASED') pair[0] += t.amount
      else pair[1] += t.amount
    }
    return [q.status === 'HELD' ? 0 : pair[0], q.status === 'RELEASED' ? 0 : pair[1]]
  })

  const catMap = new Map<string, CategoryAgg>()
  for (const t of inRange) {
    const agg = catMap.get(t.category) ?? { name: t.category, count: 0, amount: 0 }
    agg.count += 1
    agg.amount += t.amount
    catMap.set(t.category, agg)
  }

  return {
    from, to, unit, swapped, buckets, data,
    rangeText: describeRange(q.period, from, to),
    total: data.reduce((sum, [done, held]) => sum + done + held, 0),
    rows: byCategory.filter((t) => q.status === 'all' || t.status === q.status).sort((a, b) => b.date.getTime() - a.date.getTime()),
    categories: [...catMap.values()].sort((a, b) => b.amount - a.amount),
    releasedTotal: byCategory.filter((t) => t.status === 'RELEASED').reduce((sum, t) => sum + t.amount, 0),
    heldTotal: byCategory.filter((t) => t.status === 'HELD').reduce((sum, t) => sum + t.amount, 0),
  }
}

/** "theo ngay/tuan/thang/quy" cho dong ghi chu duoi so tong. */
export function unitLabel(unit: BucketUnit): string {
  return UNIT_LABEL[unit]
}

/** Dung noi dung file .csv (co BOM de Excel doc dung tieng Viet): phan thong tin loc, danh sach giao dich, roi tong theo tung ky. */
export function buildStatsCsv(result: StatsResult, opts: {
  releasedLabel: string
  category: string | null
  status: StatusFilter
}): string {
  const statusLabel: Record<LedgerStatus, string> = { RELEASED: opts.releasedLabel, HELD: 'Đang lưu trên hệ thống' }
  const rows: (string | number)[][] = [
    ['Giai đoạn', result.rangeText],
    ['Loại việc', opts.category ?? 'Tất cả'],
    ['Trạng thái', opts.status === 'all' ? 'Tất cả' : statusLabel[opts.status]],
    [],
    ['Ngày lưu trên hệ thống', 'Ngày thanh toán', 'Mã việc', 'Công việc', 'Loại việc', 'Trạng thái', 'Số tiền (VND)'],
    ...result.rows.map((t) => [
      t.heldAt ? fmtDMY(t.heldAt) : '', t.releasedAt ? fmtDMY(t.releasedAt) : '', t.id, t.title, t.category,
      statusLabel[t.status], Math.round(t.amount),
    ]),
    [],
    [`Tổng theo ${UNIT_LABEL[result.unit]}`],
    ['Kỳ', `${opts.releasedLabel} (VND)`, 'Đang lưu trên hệ thống (VND)'],
    ...result.data.map(([done, held], i) => [result.buckets[i].name, Math.round(done), Math.round(held)]),
  ]
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')
  return `﻿${csv}`
}

/** Ten file CSV: TaskConnect-chi-tieu|thu-nhap-<tu>_<den>.csv */
export function statsCsvFileName(result: StatsResult, kind: 'chi-tieu' | 'thu-nhap', period: StatsPeriod): string {
  const range = period === 'all' ? `toan-bo-den-${toIsoDate(result.to)}` : `${toIsoDate(result.from)}_${toIsoDate(result.to)}`
  return `TaskConnect-${kind}-${range}.csv`
}

import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { Select } from '../../components/Select.tsx'
import { StatusPill } from '@ds/components/marketplace/StatusPill'
import { CATEGORY_ICON_BY_NAME } from '../../features/tasks/pages/MyTasksPage.tsx'
import {
  buildStatsCsv, computeStats, defaultCustomRange, fmtDM, formatVnd, ledgerDateNote, quickRanges, startOfDay, statsCsvFileName, toIsoDate, unitLabel,
} from './statsModel.ts'
import type { LedgerEntry, StatsPeriod, StatusFilter } from './statsModel.ts'

// Khoi "Thong ke" cua man Tong quan (Poster + Tasker) - rebuild 2026-10-28 theo mockup "TaskConnect
// - Tong quan2": chon khoang thoi gian, loc loai viec/trang thai tien, bieu do cot teal (da giai
// ngan) + amber (cho giai ngan), chon cot de xem chi tiet, gom theo loai viec, danh sach giao
// dich thu gon va xuat CSV. Amber o day la TIEN dang tam giu nen hop guardrail "Amber chi danh
// cho tien". So tien suy ra tu Task THAT - xem statsModel.ts.

export interface KpiStat { label: string; value: string }

interface Props {
  role: 'poster' | 'tasker'
  /** null = du lieu chua tai xong. */
  ledger: LedgerEntry[] | null
  kpiLabel: string
  kpis: KpiStat[]
  /** Ghi chu duoi so tong (vd Tasker chua lay duoc phi nen tang). */
  amountNote?: string
}

const BAR_AREA_HEIGHT = 170
const TX_PREVIEW = 8

const PERIODS: { key: StatsPeriod; label: string }[] = [
  { key: '30d', label: '30 ngày' },
  { key: '6m', label: '6 tháng' },
  { key: '12m', label: '12 tháng' },
  { key: 'all', label: 'Toàn bộ' },
  { key: 'custom', label: 'Tùy chọn' },
]

/** Kieu nut dang vien thuoc (chon nhanh) - selected thi nen teal-50. */
function pillStyle(on: boolean): CSSProperties {
  return {
    minHeight: 32, padding: '0 var(--sp-3)', borderRadius: 'var(--r-pill)', fontFamily: 'inherit', fontSize: 'var(--fs-sm)', cursor: 'pointer',
    border: `var(--bw) solid ${on ? 'var(--teal-300)' : 'var(--border)'}`,
    background: on ? 'var(--teal-50)' : 'var(--surface-card)',
    color: on ? 'var(--teal-700)' : 'var(--text-body)',
    fontWeight: on ? 'var(--fw-bold)' : 'var(--fw-medium)',
  } as CSSProperties
}

/** Kieu nut trong thanh chon khoang thoi gian - dang chon co vien teal. */
function segStyle(on: boolean): CSSProperties {
  return {
    minHeight: 32, padding: '0 var(--sp-3)', border: 'none', borderRadius: 'var(--r-pill)', fontFamily: 'inherit', fontSize: 'var(--fs-sm)',
    cursor: 'pointer', whiteSpace: 'nowrap',
    background: on ? 'var(--surface-card)' : 'transparent',
    color: on ? 'var(--text-title)' : 'var(--text-muted)',
    fontWeight: on ? 'var(--fw-bold)' : 'var(--fw-medium)',
    boxShadow: on ? '0 0 0 2px var(--teal-300)' : 'none',
  } as CSSProperties
}

export function StatsSection({ role, ledger, kpiLabel, kpis, amountNote }: Props) {
  const isPoster = role === 'poster'
  const [today] = useState(() => startOfDay(new Date()))
  const [period, setPeriod] = useState<StatsPeriod>('6m')
  const [customOpen, setCustomOpen] = useState(false)
  const [customRange, setCustomRange] = useState(() => defaultCustomRange(today))
  const [category, setCategory] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [selected, setSelected] = useState<number | null>(null)
  const [txOpen, setTxOpen] = useState(false)
  const [exported, setExported] = useState('')

  const releasedLabel = 'Đã thanh toán'
  const entries = useMemo(() => ledger ?? [], [ledger])
  const stats = useMemo(
    () => computeStats(entries, { period, customFrom: customRange.from, customTo: customRange.to, category, status, today }),
    [entries, period, customRange, category, status, today],
  )

  const categoryNames = useMemo(() => [...new Set(entries.map((t) => t.category))].sort((a, b) => a.localeCompare(b, 'vi')), [entries])
  const n = stats.buckets.length
  const selIndex = n === 0 ? 0 : Math.min(selected ?? n - 1, n - 1)
  const selBucket = stats.buckets[selIndex]
  const selData = stats.data[selIndex] ?? [0, 0]
  const maxBar = Math.max(1, ...stats.data.map(([done, held]) => done + held))
  const labelStep = n > 12 ? Math.ceil(n / 7) : 1
  const selCount = selBucket
    ? stats.rows.filter((t) => t.date >= selBucket.from && t.date <= selBucket.to).length
    : 0

  const chartHead = (status === 'HELD'
    ? 'Đang lưu trên hệ thống'
    : period === 'all'
      ? (isPoster ? 'Đã chi từ khi tham gia' : 'Thu nhập từ khi tham gia')
      : (isPoster ? 'Đã chi qua TaskConnect' : 'Thu nhập thực nhận')) + (category ? ` · ${category}` : '')
  const rangeNote = `${stats.rangeText} · theo ${unitLabel(stats.unit)}${stats.unit === 'month' && stats.to.getMonth() === today.getMonth() && stats.to.getFullYear() === today.getFullYear() ? ` · tháng ${today.getMonth() + 1} tính đến ${fmtDM(today)}` : ''} · chạm cột để xem chi tiết`
  const maxCategory = Math.max(1, ...stats.categories.map((c) => c.amount))

  /** Doi khoang thoi gian va bo chon cot/khoi tuy chon cu. */
  const pickPeriod = (key: StatsPeriod) => {
    setSelected(null)
    if (key === 'custom') {
      setCustomOpen((open) => !(period === 'custom' && open))
      setPeriod('custom')
      return
    }
    setPeriod(key)
    setCustomOpen(false)
  }

  /** Tai file .csv bang Blob + the <a> tam - khong can thu vien. */
  const exportCsv = () => {
    const csv = buildStatsCsv(stats, { releasedLabel, category, status })
    const fileName = statsCsvFileName(stats, isPoster ? 'chi-tieu' : 'thu-nhap', period)
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setExported(`${fileName} · ${stats.rows.length} giao dịch, ${n} kỳ`)
  }

  const todayIso = toIsoDate(today)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 style={{ fontSize: 'var(--fs-h3)', flex: 1 }}>Thống kê</h2>
        <div className="flex gap-1 tc-scroll-hidden" style={{ background: 'var(--bg-sunken)', border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-pill)', padding: 3, maxWidth: '100%', overflowX: 'auto', scrollbarWidth: 'none' }}>
          {PERIODS.map((p) => (
            <button className="tc-press" key={p.key} type="button" aria-pressed={period === p.key} onClick={() => pickPeriod(p.key)} style={segStyle(period === p.key)}>
              {p.label}
            </button>
          ))}
          {period === 'custom' && (
            <button
              className="tc-press"
              type="button" aria-label="Bỏ khoảng tùy chọn"
              onClick={() => { setPeriod('6m'); setCustomOpen(false); setSelected(null) }}
              style={{ width: 32, height: 32, border: 'none', borderRadius: 'var(--r-pill)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
        <Button variant="secondary" size="sm" icon="download" onClick={exportCsv} disabled={ledger == null || stats.rows.length === 0}>
          Xuất file .csv
        </Button>
      </div>

      {customOpen && (
        <div className="flex flex-col gap-3" style={{ background: 'var(--bg-sunken)', border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-lg)', padding: 'var(--sp-4)' }}>
          <div className="flex gap-2 flex-wrap items-center">
            <span className="tc-label" style={{ minWidth: 96 }}>Chọn nhanh</span>
            {quickRanges(today).map((q) => (
              <button
                className="tc-press"
                key={q.label} type="button"
                onClick={() => { setCustomRange({ from: q.from, to: q.to }); setSelected(null) }}
                style={pillStyle(customRange.from === q.from && customRange.to === q.to)}
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="flex gap-3 flex-wrap items-end">
            {([['Từ ngày', 'from'], ['Đến ngày', 'to']] as const).map(([label, key]) => (
              <label key={key} className="flex flex-col gap-1" style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-body)' } as CSSProperties}>
                {label}
                <input
                  type="date" max={todayIso} value={customRange[key]}
                  onChange={(event) => { setCustomRange((prev) => ({ ...prev, [key]: event.target.value })); setSelected(null) }}
                  style={{ minHeight: 40, padding: '0 var(--sp-3)', border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)', background: 'var(--surface-card)', color: 'var(--text-title)', fontFamily: 'inherit', fontSize: 'var(--fs-sm)' }}
                />
              </label>
            ))}
            <span style={{ flex: 1, minWidth: 200, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Cột tự chia theo ngày khi giai đoạn từ 31 ngày trở xuống, theo tuần đến 6 tháng, dài hơn thì theo tháng.
            </span>
            <Button variant="secondary" size="sm" onClick={() => setCustomOpen(false)}>Xong</Button>
          </div>
          {stats.swapped && (
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--clay-500)' }}>
              Ngày bắt đầu đang sau ngày kết thúc. Thống kê đang hiển thị theo thứ tự đã đảo lại.
            </span>
          )}
        </div>
      )}

      {exported && (
        <div className="flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
          <Icon name="file-check" size={16} style={{ color: 'var(--teal-600)' }} />
          <span>Đã tải {exported}</span>
        </div>
      )}

      <Card padding="var(--sp-5)">
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap" style={{ gap: 'var(--sp-4) var(--sp-8)', paddingBottom: 'var(--sp-4)', borderBottom: 'var(--bw-hair) dashed var(--border)' }}>
            <div className="flex flex-col gap-1.5" style={{ width: 220, maxWidth: '100%' }}>
              <span className="tc-label">Loại việc</span>
              <Select
                value={category ?? ''}
                onChange={(event) => { setCategory(event.target.value || null); setSelected(null) }}
                options={[{ value: '', label: 'Tất cả loại việc' }, ...categoryNames.map((name) => ({ value: name, label: name }))]}
              />
            </div>
            <div className="flex flex-col gap-1.5" style={{ width: 220, maxWidth: '100%' }}>
              <span className="tc-label">Trạng thái tiền</span>
              <Select
                value={status}
                onChange={(event) => setStatus(event.target.value as StatusFilter)}
                options={[{ value: 'all', label: 'Tất cả' }, { value: 'RELEASED', label: releasedLabel }, { value: 'HELD', label: 'Đang lưu trên hệ thống' }]}
              />
            </div>
          </div>

          <div className="flex gap-6 flex-wrap items-end">
            <div className="flex flex-col gap-0.5" style={{ flex: 1, minWidth: 200 }}>
              <span className="tc-label">{chartHead}</span>
              <span className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 800, color: 'var(--text-title)', whiteSpace: 'nowrap' }}>
                {ledger == null ? '—' : formatVnd(stats.total)}
              </span>
              <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{rangeNote}</span>
              {amountNote && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{amountNote}</span>}
            </div>
            <div className="flex gap-4 flex-wrap" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-body)' }}>
              <span className="inline-flex items-center gap-1.5"><span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--teal-500)' }} />{releasedLabel}</span>
              <span className="inline-flex items-center gap-1.5"><span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--amber-400)' }} />Đang lưu trên hệ thống</span>
            </div>
          </div>

          <div className="flex flex-col gap-3" style={{ background: 'var(--bg-sunken)', borderRadius: 'var(--r-lg)', padding: 'var(--sp-4) var(--sp-5)' }}>
            <div className="flex items-baseline gap-3 flex-wrap">
              <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--text-title)' }}>{selBucket?.name ?? ''}</strong>
              <span className="tc-num" style={{ fontSize: 'var(--fs-body-lg)', fontWeight: 800, color: 'var(--text-title)' }}>{formatVnd(selData[0] + selData[1])}</span>
              <span className="tc-num" style={{ marginLeft: 'auto', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{selCount} việc</span>
            </div>
            <div className="flex flex-wrap" style={{ gap: 'var(--sp-2) var(--sp-8)' }}>
              {[
                { label: releasedLabel, color: 'var(--teal-500)', value: selData[0] },
                { label: 'Đang lưu trên hệ thống', color: 'var(--amber-400)', value: selData[1] },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2" style={{ flex: '1 1 200px', fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: item.color, flex: 'none' }} />
                  <span style={{ flex: 1 }}>{item.label}</span>
                  <span className="tc-num" style={{ fontWeight: 'var(--fw-bold)', color: 'var(--text-title)', whiteSpace: 'nowrap' } as CSSProperties}>{formatVnd(item.value)}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex gap-1.5 items-end" style={{ height: BAR_AREA_HEIGHT + 20, borderBottom: 'var(--bw) solid var(--border)' }}>
              {stats.buckets.map((bucket, i) => {
                const [done, held] = stats.data[i]
                const on = i === selIndex
                return (
                  <button
                    className="tc-press"
                    key={bucket.name} type="button" onClick={() => setSelected(i)}
                    title={`${bucket.name}: ${formatVnd(done + held)}`} aria-pressed={on}
                    style={{
                      flex: '1 1 0', minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 0,
                      border: 'none', cursor: 'pointer', borderRadius: '6px 6px 0 0', background: on ? 'var(--teal-50)' : 'transparent',
                    }}
                  >
                    <div style={{ width: '100%', maxWidth: 56, display: 'flex', flexDirection: 'column', borderRadius: '4px 4px 0 0', overflow: 'hidden' }}>
                      <div style={{ background: 'var(--amber-400)', height: Math.round((held / maxBar) * BAR_AREA_HEIGHT) }} />
                      <div style={{ background: 'var(--teal-500)', height: Math.round((done / maxBar) * BAR_AREA_HEIGHT) }} />
                    </div>
                  </button>
                )
              })}
            </div>
            <div className="flex gap-1.5" style={{ paddingTop: 6 }}>
              {stats.buckets.map((bucket, i) => (
                <span
                  key={bucket.name} className="tc-num"
                  style={{
                    flex: '1 1 0', minWidth: 0, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'visible', fontSize: 'var(--fs-xs)',
                    fontWeight: i === selIndex ? 'var(--fw-bold)' : undefined,
                    color: i === selIndex ? 'var(--text-title)' : 'var(--text-muted)',
                  } as CSSProperties}
                >
                  {(n - 1 - i) % labelStep === 0 ? bucket.short : ''}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) dashed var(--border)' }}>
            <div className="flex flex-col gap-2">
              <span className="tc-label">{isPoster ? 'Chi theo loại việc' : 'Thu nhập theo loại việc'} · {stats.rangeText}</span>
              {stats.categories.length === 0 && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có dữ liệu.</p>}
              {stats.categories.map((cat) => {
                const on = category === cat.name
                return (
                  <button
                    key={cat.name} type="button"
                    onClick={() => { setCategory(on ? null : cat.name); setSelected(null) }}
                    className="tc-press flex flex-col gap-1"
                    style={{
                      width: 'calc(100% + 2 * var(--sp-2))', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', padding: 'var(--sp-2)',
                      margin: '0 calc(-1 * var(--sp-2))', borderRadius: 'var(--r-md)',
                      border: `var(--bw) solid ${on ? 'var(--teal-300)' : 'transparent'}`, background: on ? 'var(--teal-50)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)' }}>
                      <Icon name={CATEGORY_ICON_BY_NAME[cat.name] ?? 'wrench'} size={15} style={{ color: 'var(--text-muted)' }} />
                      <span style={{ flex: 1, minWidth: 0, color: 'var(--text-body)' }}>{cat.name}</span>
                      <span className="tc-num" style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>{cat.count} việc</span>
                      <span className="tc-num" style={{ fontWeight: 'var(--fw-semibold)', color: 'var(--text-title)', whiteSpace: 'nowrap' } as CSSProperties}>{formatVnd(cat.amount)}</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 'var(--r-pill)', background: 'var(--teal-50)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 'var(--r-pill)', background: 'var(--teal-500)', width: `${Math.round((cat.amount / maxCategory) * 100)}%` }} />
                    </div>
                  </button>
                )
              })}
            </div>
            <div className="flex flex-col gap-3">
              <span className="tc-label">{kpiLabel}</span>
              <div className="grid grid-cols-2 gap-3">
                {kpis.map((kpi) => (
                  <div key={kpi.label} className="flex flex-col gap-0.5" style={{ background: 'var(--bg-sunken)', borderRadius: 'var(--r-md)', padding: 'var(--sp-3) var(--sp-4)' }}>
                    <span className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 800, color: 'var(--text-title)', lineHeight: 1.3 }}>{kpi.value}</span>
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-body)', lineHeight: 1.45 }}>{kpi.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col" style={{ paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) dashed var(--border)' }}>
            <button
              type="button" aria-expanded={txOpen} onClick={() => setTxOpen((open) => !open)}
              className="tc-link-btn flex items-center gap-3"
              style={{ minHeight: 44, padding: 0, background: 'none', border: 0, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', color: 'var(--text-title)' }}
            >
              <span className="tc-label" style={{ flex: 1 }}>Giao dịch · {stats.rangeText}</span>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{stats.rows.length} giao dịch</span>
              <span className="inline-flex items-center gap-1" style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-link)' } as CSSProperties}>
                {txOpen ? 'Thu gọn' : 'Xem giao dịch'}<Icon name={txOpen ? 'chevron-up' : 'chevron-down'} size={16} />
              </span>
            </button>
            {txOpen && (
              <>
                {stats.rows.slice(0, TX_PREVIEW).map((t) => (
                  <div
                    key={`${t.id}-${t.status}`} className="grid items-center"
                    style={{ gridTemplateColumns: '64px minmax(0,1fr) auto auto', gap: 'var(--sp-3)', padding: 'var(--sp-3) 0', borderTop: 'var(--bw-hair) solid var(--border)' }}
                  >
                    <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                      {fmtDM(t.date)}{t.date.getFullYear() !== today.getFullYear() ? `/${String(t.date.getFullYear()).slice(2)}` : ''}
                    </span>
                    <div className="flex flex-col" style={{ minWidth: 0 }}>
                      <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-title)' } as CSSProperties}>{t.title}</span>
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{t.category}{ledgerDateNote(t) ? ` · ${ledgerDateNote(t)}` : ''}</span>
                    </div>
                    {/* Nhan cua StatusPill (DS, chi doc) la "Đã thanh toán"/"Đang tạm giữ" - ghi de bang label de khop bo loc/chu thich o tren. */}
                    <StatusPill status={t.status} size="sm" label={t.status === 'RELEASED' ? releasedLabel : 'Đang lưu trên hệ thống'} />
                    <span className="tc-num" style={{ minWidth: 96, textAlign: 'right', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', whiteSpace: 'nowrap', color: 'var(--text-title)' } as CSSProperties}>
                      {formatVnd(t.amount)}
                    </span>
                  </div>
                ))}
                {stats.rows.length > TX_PREVIEW && (
                  <p style={{ padding: 'var(--sp-3) 0 0', borderTop: 'var(--bw-hair) solid var(--border)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    Còn {stats.rows.length - TX_PREVIEW} giao dịch khác trong giai đoạn này, có đủ trong file .csv.
                  </p>
                )}
                {stats.rows.length === 0 && (
                  <p style={{ padding: 'var(--sp-4) 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    Không có giao dịch khớp bộ lọc. Chọn "Tất cả loại việc" hoặc "Tất cả" để xem lại.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </Card>
    </section>
  )
}

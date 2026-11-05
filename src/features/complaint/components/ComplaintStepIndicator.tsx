import { Icon } from '@ds/components/core/Icon'

const OPEN_STEPS = ['Mở khiếu nại', 'Thương lượng', 'Phân xử', 'Kết luận']

/**
 * 4 buoc trong vong doi 1 khieu nai - dung chung cho man "Gui khieu nai" (luon current=0, khong
 * truyen meta) va man chi tiet (current theo status: NEGOTIATING→1, ARBITRATION→2, else→3, co
 * truyen meta la dong mo ta ngan duoi moi buoc, vd ngay mo/dem nguoc han thuong luong). Danh so
 * (khong dung icon ngoai check), token mau/vien dong bo voi LifecycleTracker (DS) nhung chi 4
 * buoc thay vi 6, noi buoc bang duong ke LIEN TUC (khong dash) to mau theo tien do.
 */
export function ComplaintStepIndicator({ current, meta }: { current: number; meta?: (string | null | undefined)[] }) {
  return (
    <ol style={{ display: 'flex', listStyle: 'none', margin: 0, padding: 0 }}>
      {OPEN_STEPS.map((label, i) => {
        const done = i < current
        const active = i === current
        const connectorDone = i <= current
        const fg = active ? 'var(--text-on-brand)' : done ? 'var(--teal-600)' : 'var(--text-faint)'
        const dotBg = active ? 'var(--brand)' : done ? 'var(--teal-100)' : 'var(--paper-1)'
        const stepMeta = meta?.[i]
        return (
          <li key={label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, position: 'relative' }}>
            {i > 0 && (
              <span style={{
                position: 'absolute', top: 15, right: '50%', width: '100%', height: 2,
                background: connectorDone ? 'var(--teal-300)' : 'var(--paper-2)',
              }} />
            )}
            <span style={{
              width: 32, height: 32, borderRadius: '50%', flex: '0 0 auto', zIndex: 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: dotBg, color: fg,
              border: `var(--bw) solid ${active ? 'var(--brand)' : done ? 'var(--teal-300)' : 'var(--paper-3)'}`,
              fontWeight: 'var(--fw-bold)', fontSize: 'var(--fs-sm)',
            }} className="tc-num">
              {done ? <Icon name="check" size={16} /> : i + 1}
            </span>
            <span style={{ fontSize: 'var(--fs-xs)', textAlign: 'center', fontWeight: active ? 'var(--fw-bold)' : 'var(--fw-medium)', color: active ? 'var(--text-heading)' : fg, lineHeight: 1.35 }}>
              {label}
            </span>
            {stepMeta && (
              <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', textAlign: 'center', color: active ? 'var(--brand-strong)' : 'var(--text-muted)', fontWeight: active ? 'var(--fw-bold)' : 'var(--fw-regular)', lineHeight: 1.35 }}>
                {stepMeta}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

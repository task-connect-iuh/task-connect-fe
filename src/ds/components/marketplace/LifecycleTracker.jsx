import React from 'react';
import { Icon } from '../core/Icon.jsx';

const DEFAULT_STEPS = [
  { key: 'posted', label: 'Đăng việc', icon: 'file-plus-2' },
  { key: 'matched', label: 'Ghép việc', icon: 'radar' },
  { key: 'held', label: 'Tạm giữ', icon: 'lock' },
  { key: 'inprogress', label: 'Đang thực hiện', icon: 'hard-hat' },
  { key: 'released', label: 'Thanh toán', icon: 'hand-coins' },
  { key: 'reviewed', label: 'Đánh giá', icon: 'star' }
];

/** The controlled job lifecycle, visible end to end. Money steps carry amber. */
export function LifecycleTracker({ steps = DEFAULT_STEPS, current = 0, vertical, style, ...rest }) {
  return (
    <ol {...rest} style={{
      display: 'flex', flexDirection: vertical ? 'column' : 'row', gap: vertical ? 'var(--sp-1)' : 0,
      listStyle: 'none', margin: 0, padding: 0, ...style
    }}>
      {steps.map((s, i) => {
        const done = i < current, active = i === current;
        // "inprogress" (dang thuc hien, cong viec dang duoc lam) KHONG phai cot moc tien - chi
        // "held"/"released" la that (escrow giu/giai ngan), dung dung mau tien theo dung
        // 20-design-system.md ("Tien | --money | escrow, giai ngan, vi, hoan tat. Chi vay").
        const money = s.key === 'held' || s.key === 'released';
        const fg = active ? (money ? 'var(--amber-700)' : 'var(--teal-700)') : done ? 'var(--teal-600)' : 'var(--text-faint)';
        const dotBg = active ? (money ? 'var(--money)' : 'var(--brand)') : done ? 'var(--teal-100)' : 'var(--paper-1)';
        return (
          <li key={s.key} style={{
            flex: vertical ? 'none' : 1, display: 'flex',
            flexDirection: vertical ? 'row' : 'column', alignItems: vertical ? 'flex-start' : 'center',
            gap: vertical ? 'var(--sp-3)' : 6, position: 'relative', paddingBottom: vertical ? 'var(--sp-4)' : 0
          }}>
            {!vertical && i > 0 && <span style={{
              position: 'absolute', top: 15, right: '50%', width: '100%', height: 2,
              background: done || active ? 'var(--teal-300)' : 'var(--paper-2)'
            }} />}
            {vertical && i < steps.length - 1 && <span style={{
              position: 'absolute', left: 15, top: 32, bottom: 0, width: 2,
              background: done ? 'var(--teal-300)' : 'var(--paper-2)'
            }} />}
            <span style={{
              width: 32, height: 32, borderRadius: '50%', flex: '0 0 auto', zIndex: 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: dotBg, color: active ? (money ? 'var(--amber-700)' : 'var(--text-on-brand)') : fg,
              border: `var(--bw) solid ${active ? (money ? 'var(--amber-500)' : 'var(--brand)') : done ? 'var(--teal-300)' : 'var(--paper-3)'}`,
              transition: 'background var(--dur-slow) var(--ease-out)'
            }}><Icon name={done ? 'check' : s.icon} size={16} /></span>
            <span style={{
              fontSize: vertical ? 'var(--fs-body)' : 'var(--fs-xs)', textAlign: vertical ? 'left' : 'center',
              fontWeight: active ? 'var(--fw-bold)' : 'var(--fw-medium)', color: fg, lineHeight: 1.35
            }}>{s.label}{vertical && s.meta && <span style={{ display: 'block', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontWeight: 'var(--fw-regular)' }}>{s.meta}</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}

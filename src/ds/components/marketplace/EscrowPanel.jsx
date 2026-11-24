import React from 'react';
import { MoneyAmount } from './MoneyAmount.jsx';
import { StatusPill } from './StatusPill.jsx';
import { Icon } from '../core/Icon.jsx';

/** "Where is my money right now?" — answerable in under a second. */
export function EscrowPanel({ amount = 0, status = 'HELD', note, fee, footer, style, ...rest }) {
  const held = status === 'HELD' || status === 'COMPLETED';
  return (
    <section {...rest} style={{
      background: held ? 'var(--money-tint)' : 'var(--surface-card)',
      border: `var(--bw) solid ${held ? 'var(--amber-300)' : 'var(--border)'}`,
      borderRadius: 'var(--r-lg)', overflow: 'hidden', ...style
    }}>
      <div style={{ padding: 'var(--sp-4) var(--sp-5)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-3)' }}>
          <span className="tc-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: held ? 'var(--amber-700)' : 'var(--text-muted)' }}>
            <Icon name="hand-coins" size={14} />Tiền tạm giữ
          </span>
          <StatusPill status={status} size="sm" />
        </div>
        <MoneyAmount value={amount} size="lg" tone={held ? 'money' : 'default'} />
        {note && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{note}</p>}
        {fee != null && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', borderTop: 'var(--bw-hair) dashed var(--amber-200)', paddingTop: 'var(--sp-3)' }}>
            <span>Phí nền tảng (đã hiển thị, không ẩn)</span>
            <span className="tc-num" style={{ fontWeight: 'var(--fw-bold)', color: 'var(--text-body)' }}>{fee.toLocaleString('vi-VN')} ₫</span>
          </div>
        )}
      </div>
      {footer && <div style={{ padding: 'var(--sp-4) var(--sp-5)', background: held ? 'var(--amber-100)' : 'var(--bg-app)', borderTop: `var(--bw) solid ${held ? 'var(--amber-200)' : 'var(--border-subtle)'}` }}>{footer}</div>}
    </section>
  );
}

import React from 'react';
import { Icon } from './Icon.jsx';

/** Filter / selection chip. Teal tint when selected — never amber. */
export function Chip({ selected, icon, onRemove, children, style, ...rest }) {
  return (
    <span {...rest} role={rest.onClick ? 'button' : undefined} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36,
      padding: '0 14px', borderRadius: 'var(--r-pill)',
      background: selected ? 'var(--brand-tint-strong)' : 'var(--surface-card)',
      color: selected ? 'var(--teal-700)' : 'var(--text-body)',
      border: `var(--bw) solid ${selected ? 'var(--teal-300)' : 'var(--border)'}`,
      fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)', cursor: 'pointer', userSelect: 'none', ...style
    }}>
      {icon && <Icon name={icon} size={15} />}
      {children}
      {onRemove && <Icon name="x" size={14} onClick={onRemove} style={{ cursor: 'pointer', opacity: .7 }} />}
    </span>
  );
}

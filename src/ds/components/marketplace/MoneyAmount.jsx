import React from 'react';

const SIZES = { sm: 'var(--fs-amount-sm)', md: 'var(--fs-amount)', lg: 'var(--fs-amount-lg)' };

/** VND figure with thousands separators, tabular. Amber only when the money is held or being moved. */
export function MoneyAmount({ value = 0, size = 'md', tone = 'default', label, prefix, style, ...rest }) {
  const n = typeof value === 'number' ? value.toLocaleString('vi-VN') : value;
  const color = tone === 'money' ? 'var(--amber-700)' : tone === 'muted' ? 'var(--text-muted)' : 'var(--text-title)';
  return (
    <span {...rest} style={{ display: 'inline-flex', flexDirection: 'column', gap: 2, ...style }}>
      {label && <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>{label}</span>}
      <span className="tc-num" style={{
        fontSize: SIZES[size] || SIZES.md, fontWeight: 'var(--fw-black)', letterSpacing: '-0.01em',
        color, lineHeight: 1.25, whiteSpace: 'nowrap'
      }}>{prefix}{n} <span style={{ fontSize: '0.62em', fontWeight: 'var(--fw-bold)' }}>₫</span></span>
    </span>
  );
}

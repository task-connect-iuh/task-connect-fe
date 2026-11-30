import React from 'react';

/** Label/value row for summaries, wallet ledgers and audit logs. */
export function DataRow({ label, value, numeric, strong, style, ...rest }) {
  return (
    <div {...rest} style={{
      display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--sp-4)',
      padding: 'var(--sp-3) 0', borderBottom: 'var(--bw-hair) solid var(--border-subtle)', ...style
    }}>
      <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{label}</span>
      <span className={numeric ? 'tc-num' : undefined} style={{
        fontSize: strong ? 'var(--fs-body-lg)' : 'var(--fs-body)',
        fontWeight: strong ? 'var(--fw-black)' : 'var(--fw-semibold)',
        color: 'var(--text-title)', textAlign: 'right'
      }}>{value}</span>
    </div>
  );
}

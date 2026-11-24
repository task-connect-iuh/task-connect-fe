import React from 'react';

/** Underlined segment switcher. Use for view switching inside one screen. */
export function Tabs({ tabs = [], value, onChange, style, ...rest }) {
  return (
    <div {...rest} role="tablist" style={{
      display: 'flex', gap: 'var(--sp-5)', borderBottom: 'var(--bw) solid var(--border)', ...style
    }}>
      {tabs.map(t => {
        const v = typeof t === 'string' ? t : t.value, l = typeof t === 'string' ? t : t.label;
        const count = typeof t === 'object' ? t.count : undefined;
        const on = v === value;
        return (
          <button key={v} role="tab" aria-selected={on} onClick={() => onChange && onChange(v)} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '12px 0', background: 'none',
            border: 'none', borderBottom: `3px solid ${on ? 'var(--brand)' : 'transparent'}`, marginBottom: -2,
            color: on ? 'var(--teal-700)' : 'var(--text-muted)', fontWeight: 'var(--fw-bold)',
            fontSize: 'var(--fs-body)', cursor: 'pointer', whiteSpace: 'nowrap'
          }}>
            {l}
            {count != null && <span className="tc-num" style={{
              fontSize: 'var(--fs-xs)', padding: '1px 7px', borderRadius: 'var(--r-pill)',
              background: on ? 'var(--brand-tint-strong)' : 'var(--paper-1)', color: on ? 'var(--teal-700)' : 'var(--text-muted)'
            }}>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

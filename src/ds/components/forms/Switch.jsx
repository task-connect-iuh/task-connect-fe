import React from 'react';

/** Toggle for preferences (notifications, availability). Not for money actions. */
export function Switch({ checked, onChange, label, disabled, style, ...rest }) {
  return (
    <label {...rest} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-4)',
      minHeight: 'var(--tap-min)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? .5 : 1, ...style
    }}>
      {label && <span style={{ fontSize: 'var(--fs-body)' }}>{label}</span>}
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={onChange}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <span style={{
        width: 52, height: 30, flex: '0 0 auto', borderRadius: 'var(--r-pill)', position: 'relative',
        background: checked ? 'var(--brand)' : 'var(--paper-2)',
        border: `var(--bw) solid ${checked ? 'var(--brand)' : 'var(--border)'}`,
        transition: 'background var(--dur) var(--ease)'
      }}>
        <span style={{
          position: 'absolute', top: 2, left: checked ? 24 : 2, width: 22, height: 22, borderRadius: '50%',
          background: 'var(--white)', transition: 'left var(--dur) var(--ease)'
        }} />
      </span>
    </label>
  );
}

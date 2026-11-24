import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** Checkbox with a 2px square box; label is part of the hit target. */
export function Checkbox({ checked, onChange, label, description, disabled, style, ...rest }) {
  return (
    <label {...rest} style={{
      display: 'flex', gap: 'var(--sp-3)', alignItems: description ? 'flex-start' : 'center',
      minHeight: 'var(--tap-min)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? .5 : 1, ...style
    }}>
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={onChange}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <span style={{
        width: 24, height: 24, flex: '0 0 auto', marginTop: description ? 2 : 0,
        borderRadius: 'var(--r-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: checked ? 'var(--brand)' : 'var(--surface-card)',
        border: `var(--bw) solid ${checked ? 'var(--brand)' : 'var(--border-strong)'}`,
        color: 'var(--white)', transition: 'background var(--dur-fast) var(--ease)'
      }}>{checked && <Icon name="check" size={15} />}</span>
      <span>
        <span style={{ fontSize: 'var(--fs-body)', fontWeight: description ? 'var(--fw-semibold)' : 'var(--fw-regular)' }}>{label}</span>
        {description && <span style={{ display: 'block', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{description}</span>}
      </span>
    </label>
  );
}

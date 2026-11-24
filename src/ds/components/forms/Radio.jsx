import React from 'react';

/** Single-choice control; render several with the same name. */
export function Radio({ checked, onChange, label, description, name, value, disabled, style, ...rest }) {
  return (
    <label {...rest} style={{
      display: 'flex', gap: 'var(--sp-3)', alignItems: description ? 'flex-start' : 'center',
      minHeight: 'var(--tap-min)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? .5 : 1, ...style
    }}>
      <input type="radio" name={name} value={value} checked={!!checked} disabled={disabled} onChange={onChange}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <span style={{
        width: 24, height: 24, flex: '0 0 auto', marginTop: description ? 2 : 0, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-card)',
        border: `var(--bw) solid ${checked ? 'var(--brand)' : 'var(--border-strong)'}`
      }}>{checked && <span style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--brand)' }} />}</span>
      <span>
        <span style={{ fontSize: 'var(--fs-body)', fontWeight: description ? 'var(--fw-semibold)' : 'var(--fw-regular)' }}>{label}</span>
        {description && <span style={{ display: 'block', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{description}</span>}
      </span>
    </label>
  );
}

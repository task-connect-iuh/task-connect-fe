import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** Single-line text field, 48px tall, 2px border. */
export function Input({ icon, suffix, error, numeric, style, ...rest }) {
  const [focus, setFocus] = React.useState(false);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', width: '100%',
      minHeight: 'var(--control-h)', padding: '0 var(--sp-4)',
      background: rest.disabled ? 'var(--paper-1)' : 'var(--surface-card)',
      border: `var(--bw) solid ${error ? 'var(--danger)' : focus ? 'var(--border-brand)' : 'var(--border)'}`,
      borderRadius: 'var(--r-md)', transition: 'border-color var(--dur-fast) var(--ease)', ...style
    }}>
      {icon && <Icon name={icon} size={18} style={{ color: 'var(--text-muted)' }} />}
      <input {...rest} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{
          flex: 1, minWidth: 0, border: 'none', background: 'transparent', outline: 'none',
          fontSize: 'var(--fs-body)', padding: '12px 0',
          fontVariantNumeric: numeric ? 'tabular-nums' : 'normal',
          fontWeight: numeric ? 'var(--fw-bold)' : 'var(--fw-regular)'
        }} />
      {suffix && <span style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>{suffix}</span>}
    </div>
  );
}

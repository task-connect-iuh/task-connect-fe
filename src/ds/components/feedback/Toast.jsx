import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** Transient state-change notice. Motion is allowed here: it announces a change. */
export function Toast({ tone = 'success', icon, children, style, ...rest }) {
  const fg = tone === 'money' ? 'var(--money)' : tone === 'danger' ? 'var(--clay-100)' : 'var(--teal-200)';
  return (
    <div {...rest} style={{
      display: 'flex', alignItems: 'center', gap: 'var(--sp-3)',
      padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-inverse)', color: 'var(--text-on-brand)',
      border: 'var(--bw) solid var(--teal-700)', borderRadius: 'var(--r-md)',
      boxShadow: 'var(--shadow-overlay)', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)',
      animation: 'none', ...style
    }}>
      <Icon name={icon || (tone === 'danger' ? 'octagon-alert' : tone === 'money' ? 'hand-coins' : 'check-check')} size={18} style={{ color: fg }} />
      {children}
    </div>
  );
}

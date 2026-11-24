import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** Designed-for state: empty feed, no bookings, no notifications. */
export function EmptyState({ icon = 'inbox', title, children, action, style, ...rest }) {
  return (
    <div {...rest} style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
      gap: 'var(--sp-3)', padding: 'var(--sp-10) var(--sp-5)',
      background: 'var(--bg-section)', border: 'var(--bw) dashed var(--teal-200)', borderRadius: 'var(--r-lg)', ...style
    }}>
      <span style={{
        width: 56, height: 56, borderRadius: 'var(--r-lg)', background: 'var(--teal-100)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--teal-600)'
      }}><Icon name={icon} size={26} /></span>
      {title && <h3 style={{ margin: 0 }}>{title}</h3>}
      {children && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', maxWidth: 320 }}>{children}</p>}
      {action && <div style={{ marginTop: 'var(--sp-2)' }}>{action}</div>}
    </div>
  );
}

import React from 'react';
import { IconButton } from '../core/IconButton.jsx';

/** Modal sheet: bottom sheet on mobile, centred card on desktop. */
export function Dialog({ open = true, title, subtitle, footer, onClose, sheet, children, style, ...rest }) {
  if (!open) return null;
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 40, background: 'rgba(4,37,34,.45)',
      display: 'flex', alignItems: sheet ? 'flex-end' : 'center', justifyContent: 'center', padding: sheet ? 0 : 'var(--sp-4)'
    }} onClick={onClose}>
      <div {...rest} onClick={e => e.stopPropagation()} style={{
        width: '100%', maxWidth: sheet ? 'none' : 460, background: 'var(--surface-card)',
        border: 'var(--bw) solid var(--border)',
        borderRadius: sheet ? 'var(--r-xl) var(--r-xl) 0 0' : 'var(--r-lg)',
        boxShadow: 'var(--shadow-overlay)', overflow: 'hidden', ...style
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--sp-3)', padding: 'var(--sp-5) var(--sp-5) var(--sp-3)' }}>
          <div style={{ flex: 1 }}>
            {title && <h3 style={{ margin: 0 }}>{title}</h3>}
            {subtitle && <p style={{ marginTop: 4, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{subtitle}</p>}
          </div>
          {onClose && <IconButton icon="x" label="Đóng" size="sm" onClick={onClose} style={{ margin: -6 }} />}
        </div>
        <div style={{ padding: '0 var(--sp-5) var(--sp-5)' }}>{children}</div>
        {footer && (
          <div style={{ display: 'flex', gap: 'var(--sp-3)', padding: 'var(--sp-4) var(--sp-5)', borderTop: 'var(--bw) solid var(--border-subtle)', background: 'var(--bg-app)' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

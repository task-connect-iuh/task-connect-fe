import React from 'react';

/** Label + hint + error wrapper. Every input in TaskConnect ships with a visible label. */
export function Field({ label, hint, error, required, htmlFor, children, style, ...rest }) {
  return (
    <div {...rest} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)', ...style }}>
      {label && (
        <label htmlFor={htmlFor} style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--text-title)' }}>
          {label}{required && <span style={{ color: 'var(--danger)' }}> *</span>}
        </label>
      )}
      {children}
      {(error || hint) && (
        <span style={{ fontSize: 'var(--fs-xs)', lineHeight: 1.5, color: error ? 'var(--danger)' : 'var(--text-muted)' }}>
          {error || hint}
        </span>
      )}
    </div>
  );
}

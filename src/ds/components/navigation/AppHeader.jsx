import React from 'react';
import { IconButton } from '../core/IconButton.jsx';

/** Deep-teal frame header. Title left, up to two actions right. */
export function AppHeader({ title, subtitle, onBack, actions, logoSrc, style, ...rest }) {
  return (
    <header {...rest} style={{
      display: 'flex', alignItems: 'center', gap: 'var(--sp-3)',
      padding: 'var(--sp-3) var(--sp-4)', background: 'var(--brand-deep)', color: 'var(--on-deep)', ...style
    }}>
      {onBack && <IconButton icon="arrow-left" label="Quay lại" size="sm" onClick={onBack} style={{ color: 'var(--on-deep)', marginLeft: -8 }} />}
      {logoSrc && <img src={logoSrc} alt="TaskConnect" style={{ height: 26, width: 26 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 'var(--fs-h3)', fontWeight: 'var(--fw-bold)', letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
        {subtitle && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--on-deep-muted)' }}>{subtitle}</div>}
      </div>
      <div style={{ display: 'flex', gap: 4, color: 'var(--text-on-brand)' }}>{actions}</div>
    </header>
  );
}

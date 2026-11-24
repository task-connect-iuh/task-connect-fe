import React from 'react';
import { Icon } from './Icon.jsx';

/** Round person mark: photo, or initials on a teal tint. */
export function Avatar({ name = '', src, size = 48, verified, style, ...rest }) {
  const initials = name.trim().split(/\s+/).slice(-2).map(w => w[0] || '').join('').toUpperCase();
  return (
    <span {...rest} style={{ position: 'relative', display: 'inline-flex', flex: '0 0 auto', ...style }}>
      <span style={{
        width: size, height: size, borderRadius: '50%', overflow: 'hidden',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--brand-tint-strong)', color: 'var(--teal-700)',
        border: 'var(--bw) solid var(--teal-200)',
        fontWeight: 'var(--fw-bold)', fontSize: Math.round(size * 0.36)
      }}>
        {src ? <img src={src} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
      </span>
      {verified && (
        <span style={{
          position: 'absolute', right: -2, bottom: -2, width: Math.max(16, size * 0.36), height: Math.max(16, size * 0.36),
          borderRadius: '50%', background: 'var(--brand)', color: 'var(--white)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--surface-card)'
        }}><Icon name="check" size={Math.max(9, size * 0.2)} /></span>
      )}
    </span>
  );
}

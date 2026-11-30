import React from 'react';
import { Icon } from './Icon.jsx';

/** Square icon-only control; always pass a label for screen readers. */
export function IconButton({ icon = 'circle', label, size = 'md', variant = 'ghost', style, ...rest }) {
  const dim = size === 'sm' ? 36 : size === 'lg' ? 56 : 48;
  const [hover, setHover] = React.useState(false);
  const bordered = variant === 'outline';
  return (
    <button type="button" aria-label={label} {...rest}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{
        width: dim, height: dim, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 'var(--r-md)', cursor: 'pointer',
        background: hover ? 'var(--paper-1)' : (bordered ? 'var(--surface-card)' : 'transparent'),
        color: variant === 'brand' ? 'var(--brand)' : 'var(--text-body)',
        border: `var(--bw) solid ${bordered ? 'var(--border)' : 'transparent'}`,
        transition: 'background var(--dur-fast) var(--ease)', ...style
      }}>
      <Icon name={icon} size={size === 'sm' ? 18 : 20} />
    </button>
  );
}

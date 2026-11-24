import React from 'react';
import { Icon } from './Icon.jsx';

const TONES = {
  neutral: ['var(--paper-1)', 'var(--text-body)', 'var(--paper-3)'],
  brand: ['var(--brand-tint)', 'var(--teal-700)', 'var(--teal-200)'],
  money: ['var(--money-tint)', 'var(--amber-700)', 'var(--amber-200)'],
  success: ['var(--success-tint)', 'var(--teal-700)', 'var(--teal-200)'],
  warning: ['var(--warning-tint)', 'var(--amber-700)', 'var(--amber-200)'],
  danger: ['var(--danger-tint)', 'var(--clay-500)', '#E7C4BB'],
  info: ['var(--info-tint)', 'var(--slate-500)', '#C3D6DE']
};

/** Small status label. Solid variant for state pills on dark surfaces. */
export function Badge({ tone = 'neutral', icon, solid, children, style, ...rest }) {
  const [bg, fg, bd] = TONES[tone] || TONES.neutral;
  return (
    <span {...rest} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 10px', borderRadius: 'var(--r-pill)',
      background: solid ? fg : bg, color: solid ? 'var(--white)' : fg,
      border: `var(--bw-hair) solid ${solid ? fg : bd}`,
      fontSize: 'var(--fs-xs)', lineHeight: 1.4, fontWeight: 'var(--fw-bold)', whiteSpace: 'nowrap', ...style
    }}>{icon && <Icon name={icon} size={13} />}{children}</span>
  );
}

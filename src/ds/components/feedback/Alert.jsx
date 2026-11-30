import React from 'react';
import { Icon } from '../core/Icon.jsx';

const TONES = {
  info: ['var(--info-tint)', 'var(--slate-500)', 'info'],
  success: ['var(--success-tint)', 'var(--teal-700)', 'check-check'],
  warning: ['var(--warning-tint)', 'var(--amber-700)', 'triangle-alert'],
  danger: ['var(--danger-tint)', 'var(--clay-500)', 'octagon-alert'],
  money: ['var(--money-tint)', 'var(--amber-700)', 'hand-coins']
};

/** Inline banner. Fees, escrow terms and dispute rules live here — never in a tooltip. */
export function Alert({ tone = 'info', title, icon, action, children, style, ...rest }) {
  const [bg, fg, defIcon] = TONES[tone] || TONES.info;
  return (
    <div {...rest} style={{
      display: 'flex', gap: 'var(--sp-3)', padding: 'var(--sp-4)', background: bg,
      border: `var(--bw) solid ${fg}22`, borderRadius: 'var(--r-md)', ...style
    }}>
      <Icon name={icon || defIcon} size={20} style={{ color: fg, marginTop: 2 }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {title && <strong style={{ fontSize: 'var(--fs-body)', color: fg }}>{title}</strong>}
        {children && <div style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.55, color: 'var(--text-body)' }}>{children}</div>}
        {action && <div style={{ marginTop: 'var(--sp-2)' }}>{action}</div>}
      </div>
    </div>
  );
}

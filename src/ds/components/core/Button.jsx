import React from 'react';
import { Icon } from './Icon.jsx';

const SIZES = {
  sm: { h: 'var(--control-h-sm)', px: 14, fs: 'var(--fs-sm)', icon: 16, r: 'var(--r-sm)' },
  md: { h: 'var(--control-h)', px: 20, fs: 'var(--fs-body)', icon: 18, r: 'var(--r-md)' },
  lg: { h: 'var(--control-h-lg)', px: 26, fs: 'var(--fs-body-lg)', icon: 20, r: 'var(--r-lg)' }
};
const VARIANTS = {
  primary: { bg: 'var(--brand)', fg: 'var(--text-on-brand)', bd: 'var(--brand)', hoverBg: 'var(--brand-strong)' },
  secondary: { bg: 'transparent', fg: 'var(--brand-strong)', bd: 'var(--brand-strong)', hoverBg: 'var(--brand-tint)' },
  money: { bg: 'var(--money)', fg: 'var(--money-fg)', bd: 'var(--money)', hoverBg: 'var(--amber-300)' },
  ghost: { bg: 'transparent', fg: 'var(--text-body)', bd: 'transparent', hoverBg: 'var(--paper-1)' },
  danger: { bg: 'transparent', fg: 'var(--danger)', bd: 'var(--danger)', hoverBg: 'var(--danger-tint)' }
};

/** The one button. Primary = teal frame action; money = escrow/payout only. */
export function Button({ variant = 'primary', size = 'md', icon, iconAfter, block, disabled, children, style, ...rest }) {
  const s = SIZES[size] || SIZES.md, v = VARIANTS[variant] || VARIANTS.primary;
  const [hover, setHover] = React.useState(false);
  const [press, setPress] = React.useState(false);
  return (
    <button type="button" disabled={disabled} {...rest}
      onMouseEnter={e => { setHover(true); rest.onMouseEnter && rest.onMouseEnter(e); }}
      onMouseLeave={e => { setHover(false); setPress(false); rest.onMouseLeave && rest.onMouseLeave(e); }}
      onMouseDown={() => setPress(true)} onMouseUp={() => setPress(false)}
      style={{
        display: block ? 'flex' : 'inline-flex', width: block ? '100%' : 'auto',
        alignItems: 'center', justifyContent: 'center', gap: 'var(--sp-2)',
        minHeight: s.h, padding: `0 ${s.px}px`, borderRadius: s.r,
        fontFamily: 'var(--font-core)', fontSize: s.fs, fontWeight: 'var(--fw-bold)', lineHeight: 1,
        background: disabled ? 'var(--paper-2)' : (hover ? v.hoverBg : v.bg),
        color: disabled ? 'var(--text-faint)' : v.fg,
        border: `var(--bw) solid ${disabled ? 'var(--paper-2)' : v.bd}`,
        cursor: disabled ? 'not-allowed' : 'pointer',
        transform: press && !disabled ? 'translateY(1px)' : 'none',
        transition: `background var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease)`,
        ...style
      }}>
      {icon && <Icon name={icon} size={s.icon} />}
      {children}
      {iconAfter && <Icon name={iconAfter} size={s.icon} />}
    </button>
  );
}

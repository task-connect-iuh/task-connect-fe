import React from 'react';

const TONES = {
  plain: { bg: 'var(--surface-card)', bd: 'var(--border)' },
  brand: { bg: 'var(--brand-tint)', bd: 'var(--teal-200)' },
  money: { bg: 'var(--money-tint)', bd: 'var(--amber-200)' },
  sunken: { bg: 'var(--bg-sunken)', bd: 'var(--border-subtle)' },
  inverse: { bg: 'var(--surface-inverse)', bd: 'var(--teal-700)' }
};

/** Bordered surface. Structure comes from the 2px border, not shadow. */
export function Card({ tone = 'plain', padding = 'var(--sp-5)', interactive, as: Tag = 'div', children, style, ...rest }) {
  const t = TONES[tone] || TONES.plain;
  const [hover, setHover] = React.useState(false);
  return (
    <Tag {...rest}
      onMouseEnter={() => interactive && setHover(true)} onMouseLeave={() => interactive && setHover(false)}
      style={{
        background: t.bg, border: `var(--bw) solid ${hover ? 'var(--border-brand)' : t.bd}`,
        borderRadius: 'var(--r-lg)', padding, color: tone === 'inverse' ? 'var(--text-on-brand)' : 'inherit',
        cursor: interactive ? 'pointer' : 'default',
        transition: 'border-color var(--dur-fast) var(--ease)', ...style
      }}>{children}</Tag>
  );
}

import React from 'react';

/** Multi-line field — the free-text job description is the product's front door. */
export function Textarea({ error, rows = 4, style, ...rest }) {
  const [focus, setFocus] = React.useState(false);
  return (
    <textarea rows={rows} {...rest} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={{
        width: '100%', padding: 'var(--sp-3) var(--sp-4)', resize: 'vertical',
        background: 'var(--surface-card)', color: 'var(--text-body)',
        border: `var(--bw) solid ${error ? 'var(--danger)' : focus ? 'var(--border-brand)' : 'var(--border)'}`,
        borderRadius: 'var(--r-md)', fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)',
        fontFamily: 'var(--font-core)', outline: 'none',
        transition: 'border-color var(--dur-fast) var(--ease)', ...style
      }} />
  );
}

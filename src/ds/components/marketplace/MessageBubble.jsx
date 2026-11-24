import React from 'react';

/** Booking-scoped chat bubble. */
export function MessageBubble({ mine, time, children, style, ...rest }) {
  return (
    <div {...rest} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', ...style }}>
      <div style={{
        maxWidth: '78%', padding: 'var(--sp-3) var(--sp-4)',
        background: mine ? 'var(--brand)' : 'var(--surface-card)',
        color: mine ? 'var(--text-on-brand)' : 'var(--text-body)',
        border: `var(--bw) solid ${mine ? 'var(--brand)' : 'var(--border)'}`,
        borderRadius: mine ? 'var(--r-lg) var(--r-lg) var(--r-sm) var(--r-lg)' : 'var(--r-lg) var(--r-lg) var(--r-lg) var(--r-sm)',
        fontSize: 'var(--fs-body)', lineHeight: 1.55
      }}>
        {children}
        {time && <span className="tc-num" style={{ display: 'block', marginTop: 4, fontSize: 'var(--fs-xs)', opacity: .7 }}>{time}</span>}
      </div>
    </div>
  );
}

import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** Reputation score with its breakdown always reachable — never an unexplained number. */
export function TrustScore({ score = 0, reviews, size = 'md', onExplain, style, ...rest }) {
  const lg = size === 'lg';
  const low = score < 3.5;
  return (
    <span {...rest} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', ...style }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: low ? 'var(--clay-500)' : 'var(--teal-700)' }}>
        <Icon name="star" size={lg ? 20 : 16} />
        <span className="tc-num" style={{ fontSize: lg ? 'var(--fs-amount)' : 'var(--fs-body)', fontWeight: 'var(--fw-black)' }}>{score.toFixed(1)}</span>
      </span>
      {reviews != null && <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>({reviews})</span>}
      {onExplain && (
        <button onClick={onExplain} style={{
          background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-link)',
          fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', textDecoration: 'underline', textUnderlineOffset: 2
        }}>Cách tính</button>
      )}
    </span>
  );
}

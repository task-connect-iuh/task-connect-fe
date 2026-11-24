import React from 'react';
import { Avatar } from '../core/Avatar.jsx';
import { Icon } from '../core/Icon.jsx';

/** Two-way review entry. `tags` are the quick-pick rating tags (e.g. "Đúng giờ") shown as small static pills below the comment. */
export function ReviewRow({ name, avatar, score = 0, date, role, tags, children, style, ...rest }) {
  return (
    <div {...rest} style={{ display: 'flex', gap: 'var(--sp-3)', padding: 'var(--sp-4) 0', borderBottom: 'var(--bw-hair) solid var(--border-subtle)', ...style }}>
      <Avatar name={name} src={avatar} size={40} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 'var(--fs-body)' }}>{name}</strong>
          {role && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>· {role}</span>}
          <span style={{ display: 'inline-flex', gap: 1, marginLeft: 'auto', color: 'var(--teal-600)' }}>
            {[1, 2, 3, 4, 5].map(i => <Icon key={i} name={i <= Math.round(score) ? 'star' : 'star-off'} size={13} style={{ opacity: i <= Math.round(score) ? 1 : .3 }} />)}
          </span>
        </div>
        <p style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-body)' }}>{children}</p>
        {tags && tags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {tags.map(tag => (
              <span key={tag} style={{
                display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 10px',
                borderRadius: 'var(--r-pill)', background: 'var(--brand-tint)', color: 'var(--teal-700)',
                fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-semibold)'
              }}>{tag}</span>
            ))}
          </div>
        )}
        {date && <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>{date}</span>}
      </div>
    </div>
  );
}

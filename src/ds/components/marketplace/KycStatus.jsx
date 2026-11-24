import React from 'react';
import { Icon } from '../core/Icon.jsx';

const MAP = {
  unverified: { label: 'Chưa xác minh', icon: 'shield', fg: 'var(--text-muted)', bg: 'var(--paper-1)', bd: 'var(--paper-3)' },
  pending: { label: 'Đang chờ duyệt', icon: 'shield-question', fg: 'var(--slate-500)', bg: 'var(--slate-100)', bd: '#C3D6DE' },
  approved: { label: 'Đã xác minh', icon: 'shield-check', fg: 'var(--teal-700)', bg: 'var(--teal-50)', bd: 'var(--teal-200)' },
  rejected: { label: 'Bị từ chối', icon: 'shield-x', fg: 'var(--clay-500)', bg: 'var(--clay-100)', bd: '#E7C4BB' }
};

/** KYC state with the reason always spelled out — a rejection never appears bare. */
export function KycStatus({ state = 'pending', reason, action, style, ...rest }) {
  const s = MAP[state] || MAP.pending;
  return (
    <div {...rest} style={{
      display: 'flex', gap: 'var(--sp-3)', padding: 'var(--sp-4)', background: s.bg,
      border: `var(--bw) solid ${s.bd}`, borderRadius: 'var(--r-md)', ...style
    }}>
      <Icon name={s.icon} size={22} style={{ color: s.fg, marginTop: 1 }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <strong style={{ fontSize: 'var(--fs-body)', color: s.fg }}>Xác minh danh tính · {s.label}</strong>
        {reason && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>{reason}</span>}
        {action && <div style={{ marginTop: 'var(--sp-2)' }}>{action}</div>}
      </div>
    </div>
  );
}

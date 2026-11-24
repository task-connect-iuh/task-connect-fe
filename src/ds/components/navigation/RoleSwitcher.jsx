import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** One-tap Poster ↔ Tasker switch. Context change must be visible. */
export function RoleSwitcher({ value = 'poster', onChange, compact, style, ...rest }) {
  const roles = [
    { value: 'poster', label: compact ? 'Đăng việc' : 'Người đăng việc', icon: 'clipboard-list' },
    { value: 'tasker', label: compact ? 'Nhận việc' : 'Người nhận việc', icon: 'hard-hat' }
  ];
  return (
    <div {...rest} style={{
      display: 'flex', gap: 4, padding: 4, background: 'rgba(255,255,255,.10)',
      border: 'var(--bw) solid rgba(255,255,255,.18)', borderRadius: 'var(--r-pill)', ...style
    }}>
      {roles.map(r => {
        const on = r.value === value;
        return (
          <button key={r.value} onClick={() => onChange && onChange(r.value)} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: compact ? '9px 12px' : '9px 14px', borderRadius: 'var(--r-pill)',
            background: on ? 'var(--role-active-bg)' : 'transparent', color: on ? 'var(--role-active-fg)' : 'var(--role-idle-fg)',
            border: 'none', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', cursor: 'pointer',
            transition: 'background var(--dur) var(--ease)', whiteSpace: 'nowrap'
          }}>
            <Icon name={r.icon} size={16} />{r.label}
          </button>
        );
      })}
    </div>
  );
}

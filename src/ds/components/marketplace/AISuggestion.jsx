import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** AI output: labelled as a suggestion, overridable in one tap, never silently applied. */
export function AISuggestion({ label = 'Gợi ý từ AI', value, confidence, onAccept, onOverride, accepted, children, style, ...rest }) {
  return (
    <div {...rest} style={{
      display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-4)',
      background: 'var(--bg-section)', border: 'var(--bw) dashed var(--teal-300)', borderRadius: 'var(--r-md)', ...style
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
        <Icon name="sparkles" size={15} style={{ color: 'var(--teal-600)' }} />
        <span className="tc-label" style={{ color: 'var(--teal-700)' }}>{label}</span>
        {confidence != null && <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>độ tin cậy {confidence}%</span>}
      </div>
      {value && <strong style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)' }}>{value}</strong>}
      {children && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>{children}</div>}
      <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
        {onAccept && (
          <button onClick={onAccept} style={{
            minHeight: 36, padding: '0 14px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
            background: accepted ? 'var(--brand)' : 'var(--surface-card)', color: accepted ? 'var(--text-on-brand)' : 'var(--teal-700)',
            border: 'var(--bw) solid var(--teal-500)', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)'
          }}>{accepted ? 'Đã dùng gợi ý' : 'Dùng gợi ý'}</button>
        )}
        {onOverride && (
          <button onClick={onOverride} style={{
            minHeight: 36, padding: '0 14px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
            background: 'transparent', color: 'var(--text-body)', border: 'var(--bw) solid var(--border)',
            fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)'
          }}>Tự chọn lại</button>
        )}
      </div>
    </div>
  );
}

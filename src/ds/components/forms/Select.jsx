import React from 'react';
import { Icon } from '../core/Icon.jsx';

/** Native select in TaskConnect clothing. */
export function Select({ options = [], error, style, ...rest }) {
  const [focus, setFocus] = React.useState(false);
  return (
    <div style={{ position: 'relative', width: '100%', ...style }}>
      <select {...rest} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{
          width: '100%', minHeight: 'var(--control-h)', padding: '0 44px 0 var(--sp-4)',
          appearance: 'none', background: 'var(--surface-card)', color: 'var(--text-body)',
          border: `var(--bw) solid ${error ? 'var(--danger)' : focus ? 'var(--border-brand)' : 'var(--border)'}`,
          borderRadius: 'var(--r-md)', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-core)', outline: 'none'
        }}>
        {options.map(o => {
          const v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label;
          return <option key={v} value={v}>{l}</option>;
        })}
      </select>
      <Icon name="chevron-down" size={18}
        style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
    </div>
  );
}

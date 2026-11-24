import React from 'react';
import { Icon } from './Icon.jsx';

const KEY = 'tc-theme';

/** Light/dark switch. Writes data-theme on <html> and remembers the choice. */
export function ThemeToggle({ onChange, style, ...rest }) {
  const [theme, setTheme] = React.useState(() => {
    if (typeof document === 'undefined') return 'light';
    return document.documentElement.dataset.theme || (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || 'light';
  });
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : '';
    try { localStorage.setItem(KEY, theme); } catch (e) { }
    onChange && onChange(theme);
  }, [theme]);
  const dark = theme === 'dark';
  return (
    <button type="button" {...rest} onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
      title={dark ? 'Chế độ sáng' : 'Chế độ tối'}
      style={{
        width: 44, height: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 'var(--r-md)', cursor: 'pointer', background: 'transparent',
        border: 'var(--bw) solid transparent', color: 'inherit',
        transition: 'background var(--dur-fast) var(--ease)', ...style
      }}>
      <Icon name={dark ? 'sun' : 'moon'} size={19} />
    </button>
  );
}

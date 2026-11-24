import * as React from 'react';
export interface ThemeToggleProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Called with 'light' | 'dark' whenever the theme changes. */
  onChange?: (theme: 'light' | 'dark') => void;
}
export declare function ThemeToggle(props: ThemeToggleProps): JSX.Element;

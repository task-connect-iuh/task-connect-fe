import * as React from 'react';
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Lucide icon name. */
  icon?: string;
  /** Accessible label — required, the button has no visible text. */
  label: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'ghost' | 'outline' | 'brand';
}
export declare function IconButton(props: IconButtonProps): JSX.Element;

import * as React from 'react';
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'brand' | 'money' | 'success' | 'warning' | 'danger' | 'info';
  /** Lucide icon name shown before the label. */
  icon?: string;
  /** Filled instead of tinted. */
  solid?: boolean;
}
export declare function Badge(props: BadgeProps): JSX.Element;

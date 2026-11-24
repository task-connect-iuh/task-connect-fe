import * as React from 'react';
/**
 * Primary action control.
 * @startingPoint section="Core" subtitle="Nút chính, phụ, tiền và ghost" viewport="700x220"
 */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = teal frame action; money = escrow/payout ONLY; danger for destructive. */
  variant?: 'primary' | 'secondary' | 'money' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  /** Lucide icon name shown before the label. */
  icon?: string;
  /** Lucide icon name shown after the label. */
  iconAfter?: string;
  /** Full-width — the default on mobile forms. */
  block?: boolean;
  disabled?: boolean;
}
export declare function Button(props: ButtonProps): JSX.Element;

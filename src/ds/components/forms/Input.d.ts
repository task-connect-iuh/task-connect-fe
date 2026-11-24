import * as React from 'react';
/**
 * Single-line text field.
 * @startingPoint section="Forms" subtitle="Ô nhập 48px, viền 2px" viewport="700x160"
 */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Lucide icon rendered inside, at the left. */
  icon?: string;
  /** Trailing unit, e.g. "₫" or "km". */
  suffix?: string;
  error?: boolean;
  /** Tabular, bold figures — use for money, distance, ratings. */
  numeric?: boolean;
}
export declare function Input(props: InputProps): JSX.Element;

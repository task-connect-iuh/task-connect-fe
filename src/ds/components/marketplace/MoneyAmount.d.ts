import * as React from 'react';
/**
 * VND figure — always the loudest element in its card.
 * @startingPoint section="Money" subtitle="Số tiền VND, chữ số tabular" viewport="700x150"
 */
export interface MoneyAmountProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Number in đồng, or a pre-formatted string. */
  value?: number | string;
  size?: 'sm' | 'md' | 'lg';
  /** money = amber (held / moving funds); muted for secondary references. */
  tone?: 'default' | 'money' | 'muted';
  /** Uppercase caption above the figure. */
  label?: string;
  /** e.g. "+" or "−". */
  prefix?: string;
}
export declare function MoneyAmount(props: MoneyAmountProps): JSX.Element;

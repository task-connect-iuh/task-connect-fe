import * as React from 'react';
/**
 * Bordered content surface.
 * @startingPoint section="Core" subtitle="Bề mặt viền 2px, 5 tông" viewport="700x200"
 */
export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  tone?: 'plain' | 'brand' | 'money' | 'sunken' | 'inverse';
  /** CSS padding value. Default var(--sp-5). */
  padding?: string;
  /** Adds hover border highlight + pointer cursor. */
  interactive?: boolean;
  as?: keyof JSX.IntrinsicElements;
}
export declare function Card(props: CardProps): JSX.Element;

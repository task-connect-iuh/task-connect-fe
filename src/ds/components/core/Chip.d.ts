import * as React from 'react';
export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  selected?: boolean;
  icon?: string;
  /** Renders a dismiss × when provided. */
  onRemove?: (e: React.MouseEvent) => void;
}
export declare function Chip(props: ChipProps): JSX.Element;

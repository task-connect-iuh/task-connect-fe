import * as React from 'react';
export interface DialogProps extends React.HTMLAttributes<HTMLDivElement> {
  open?: boolean;
  title?: string;
  subtitle?: string;
  /** Footer row, usually two Buttons. */
  footer?: React.ReactNode;
  onClose?: () => void;
  /** Bottom-sheet presentation (mobile default). */
  sheet?: boolean;
}
export declare function Dialog(props: DialogProps): JSX.Element;

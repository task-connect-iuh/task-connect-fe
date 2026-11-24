import * as React from 'react';
export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'info' | 'success' | 'warning' | 'danger' | 'money';
  title?: string;
  /** Override the tone's default Lucide icon. */
  icon?: string;
  /** Node rendered under the body, usually a Button. */
  action?: React.ReactNode;
}
export declare function Alert(props: AlertProps): JSX.Element;

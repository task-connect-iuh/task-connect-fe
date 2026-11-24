import * as React from 'react';
export interface ToastProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'success' | 'danger' | 'money';
  icon?: string;
}
export declare function Toast(props: ToastProps): JSX.Element;

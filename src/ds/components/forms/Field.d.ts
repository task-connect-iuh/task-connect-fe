import * as React from 'react';
export interface FieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  /** Helper text below the control. */
  hint?: string;
  /** Error message — replaces the hint and turns clay. */
  error?: string;
  required?: boolean;
  htmlFor?: string;
}
export declare function Field(props: FieldProps): JSX.Element;

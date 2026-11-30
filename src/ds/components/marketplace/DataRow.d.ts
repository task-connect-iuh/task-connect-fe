import * as React from 'react';
export interface DataRowProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: React.ReactNode;
  value?: React.ReactNode;
  /** Tabular figures for the value. */
  numeric?: boolean;
  /** Emphasised total row. */
  strong?: boolean;
}
export declare function DataRow(props: DataRowProps): JSX.Element;

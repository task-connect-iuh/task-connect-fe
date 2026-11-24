import * as React from 'react';
export interface TabItem { value: string; label: string; count?: number }
export interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  tabs?: Array<string | TabItem>;
  value?: string;
  onChange?: (value: string) => void;
}
export declare function Tabs(props: TabsProps): JSX.Element;

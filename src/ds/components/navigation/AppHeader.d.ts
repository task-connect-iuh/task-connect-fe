import * as React from 'react';
export interface AppHeaderProps extends React.HTMLAttributes<HTMLElement> {
  title?: React.ReactNode;
  subtitle?: string;
  /** Shows a back chevron when provided. */
  onBack?: () => void;
  actions?: React.ReactNode;
  /** Path to the TaskConnect mark, shown left of the title. */
  logoSrc?: string;
}
export declare function AppHeader(props: AppHeaderProps): JSX.Element;

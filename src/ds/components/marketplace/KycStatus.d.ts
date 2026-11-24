import * as React from 'react';
export interface KycStatusProps extends React.HTMLAttributes<HTMLDivElement> {
  state?: 'unverified' | 'pending' | 'approved' | 'rejected';
  /** Plain-language reason or next step. Mandatory for 'rejected'. */
  reason?: string;
  action?: React.ReactNode;
}
export declare function KycStatus(props: KycStatusProps): JSX.Element;

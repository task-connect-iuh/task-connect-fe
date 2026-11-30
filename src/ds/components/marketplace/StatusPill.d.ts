import * as React from 'react';
export type TaskStatus = 'PENDING' | 'HELD' | 'RELEASED' | 'REFUNDED' | 'FAILED'
  | 'MATCHING' | 'BOOKED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';
/**
 * Booking + payment state label.
 * @startingPoint section="Money" subtitle="Trạng thái vòng đời & thanh toán" viewport="700x180"
 */
export interface StatusPillProps extends React.HTMLAttributes<HTMLSpanElement> {
  status?: TaskStatus;
  /** Override the canonical Vietnamese label (rare). */
  label?: string;
  size?: 'sm' | 'md';
}
export declare function StatusPill(props: StatusPillProps): JSX.Element;
export declare const PAYMENT_STATES: Record<TaskStatus, { label: string; icon: string; fg: string; bg: string; bd?: string }>;

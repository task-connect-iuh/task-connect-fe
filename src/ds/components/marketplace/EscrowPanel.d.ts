import * as React from 'react';
import { TaskStatus } from './StatusPill';
/**
 * Escrow summary block.
 * @startingPoint section="Money" subtitle="Khối tiền tạm giữ, phí hiển thị rõ" viewport="700x340"
 */
export interface EscrowPanelProps extends React.HTMLAttributes<HTMLElement> {
  /** Amount in đồng. */
  amount?: number;
  status?: TaskStatus;
  /** Plain-language explanation of what happens next. */
  note?: string;
  /** Platform fee in đồng — shown in the open, never hidden in a tooltip. */
  fee?: number;
  /** Action row, usually a money Button. */
  footer?: React.ReactNode;
}
export declare function EscrowPanel(props: EscrowPanelProps): JSX.Element;

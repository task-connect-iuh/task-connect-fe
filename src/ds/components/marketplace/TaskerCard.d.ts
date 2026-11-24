import * as React from 'react';
/**
 * Matched-Tasker row.
 * @startingPoint section="Marketplace" subtitle="Thẻ Tasker được gợi ý" viewport="700x280"
 */
export interface TaskerCardProps extends React.HTMLAttributes<HTMLDivElement> {
  name?: string;
  avatar?: string;
  /** KYC verified — shows check badge + label. */
  verified?: boolean;
  score?: number;
  reviews?: number;
  distanceKm?: number;
  /** Skill-match percentage, 0–100. */
  matchPct?: number;
  /** Indicative rate in đồng. */
  rate?: number;
  /** Rate unit label. Default "/giờ". */
  rateUnit?: string;
  skills?: string[];
  /** Action row, usually a Button. */
  action?: React.ReactNode;
}
export declare function TaskerCard(props: TaskerCardProps): JSX.Element;

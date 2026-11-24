import * as React from 'react';
import { TaskStatus } from './StatusPill';
/**
 * Job row for feeds and dashboards.
 * @startingPoint section="Marketplace" subtitle="Thẻ công việc trong feed" viewport="700x220"
 */
export interface TaskCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  /** Category chip label. */
  category?: string;
  /** Budget in đồng. */
  budget?: number;
  distanceKm?: number;
  /** Human time window, e.g. "Thứ 5, 14:00". */
  when?: string;
  status?: TaskStatus;
  applicants?: number;
  /** Neutral timing note — never a countdown or pressure device. */
  urgentLabel?: string;
}
export declare function TaskCard(props: TaskCardProps): JSX.Element;

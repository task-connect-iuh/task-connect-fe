import * as React from 'react';
import { TaskStatus } from './StatusPill';
/**
 * A job as one row of many — the unit of the multi-job dashboard.
 * @startingPoint section="Marketplace" subtitle="Hàng công việc trong danh sách nhiều việc" viewport="880x260"
 */
export interface JobListRowProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  category?: string;
  /** Booking code, rendered in mono. */
  code?: string;
  place?: string;
  when?: string;
  /** Amount in đồng. */
  amount?: number;
  /** Caption above the amount, e.g. "Bạn nhận được". */
  amountLabel?: string;
  status?: TaskStatus;
  /** Lifecycle step index 0–6, drives the compact 7-segment bar. */
  stage?: number;
  /** Short label for the current step, e.g. "Chờ nghiệm thu". */
  stageLabel?: string;
  /** The other party. Omit while the job is still matching. */
  counterpart?: { name: string; score?: number; reviews?: number; verified?: boolean };
  /** Word used when there is no counterpart yet. */
  counterpartRole?: string;
  /** Raises the row to the money tone — use only when this job is blocked on the viewer. */
  needsAction?: boolean;
  /** Row actions, right-aligned in the footer. */
  actions?: React.ReactNode;
}
export declare function JobListRow(props: JobListRowProps): JSX.Element;

import * as React from 'react';
export interface LifecycleStep { key: string; label: string; icon: string; meta?: string }
/**
 * Job lifecycle progress.
 * @startingPoint section="Money" subtitle="Vòng đời công việc 6 bước" viewport="700x180"
 */
export interface LifecycleTrackerProps extends React.HTMLAttributes<HTMLOListElement> {
  /** Defaults to the canonical 6-step lifecycle. */
  steps?: LifecycleStep[];
  /** Index of the active step. */
  current?: number;
  /** Vertical timeline with per-step meta (the state-history view). */
  vertical?: boolean;
}
export declare function LifecycleTracker(props: LifecycleTrackerProps): JSX.Element;

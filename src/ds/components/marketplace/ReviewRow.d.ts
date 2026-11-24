import * as React from 'react';
export interface ReviewRowProps extends React.HTMLAttributes<HTMLDivElement> {
  name?: string;
  avatar?: string;
  /** 0–5. */
  score?: number;
  /** Formatted date string, e.g. "12/07/2026". */
  date?: string;
  /** "Người đăng việc" | "Người nhận việc". */
  role?: string;
  /** Quick-pick rating tags chosen when submitting (e.g. ["Đúng giờ"]) — rendered as small static pills, undefined/empty renders nothing. */
  tags?: string[];
}
export declare function ReviewRow(props: ReviewRowProps): JSX.Element;

import * as React from 'react';
export interface TrustScoreProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** 0–5, one decimal. Under 3.5 renders in clay as a low-trust flag. */
  score?: number;
  /** Review count shown in parentheses. */
  reviews?: number;
  size?: 'md' | 'lg';
  /** Opens the "how this is calculated" explanation. */
  onExplain?: () => void;
}
export declare function TrustScore(props: TrustScoreProps): JSX.Element;

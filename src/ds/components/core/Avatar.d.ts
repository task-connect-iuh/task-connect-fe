import * as React from 'react';
export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Full name — initials are derived from the last two words. */
  name?: string;
  src?: string;
  /** Diameter in px. Default 48. */
  size?: number;
  /** Shows the KYC-verified check badge. */
  verified?: boolean;
}
export declare function Avatar(props: AvatarProps): JSX.Element;

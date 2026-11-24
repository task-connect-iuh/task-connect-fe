import * as React from 'react';
export interface IconProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Lucide icon name in kebab-case, e.g. "wallet", "shield-check". */
  name?: string;
  /** Pixel size of the square glyph. Default 20. */
  size?: number;
  /** Override the glyph colour; defaults to currentColor. */
  strokeColor?: string;
  /** Render as a solid glyph (fill="currentColor") instead of outline — e.g. selected stars in a rating picker. */
  filled?: boolean;
}
export declare function Icon(props: IconProps): JSX.Element;

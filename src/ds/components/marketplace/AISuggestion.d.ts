import * as React from 'react';
/**
 * Labelled, overridable AI output.
 * @startingPoint section="Money" subtitle="Gợi ý AI có nhãn, sửa được" viewport="700x240"
 */
export interface AISuggestionProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Caption. Default "Gợi ý từ AI". */
  label?: string;
  /** The suggested value, e.g. a category or price range. */
  value?: React.ReactNode;
  /** 0–100 confidence, shown as plain text. */
  confidence?: number;
  onAccept?: () => void;
  onOverride?: () => void;
  accepted?: boolean;
}
export declare function AISuggestion(props: AISuggestionProps): JSX.Element;

import * as React from 'react';
export interface MessageBubbleProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Outgoing message — teal fill, right aligned. */
  mine?: boolean;
  /** Timestamp, e.g. "14:32". */
  time?: string;
}
export declare function MessageBubble(props: MessageBubbleProps): JSX.Element;

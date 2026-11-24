import * as React from 'react';
/**
 * Poster ↔ Tasker context switch.
 * @startingPoint section="Navigation" subtitle="Chuyển vai trò một chạm" viewport="700x150"
 */
export interface RoleSwitcherProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: 'poster' | 'tasker';
  /** Short labels ("Đăng việc" / "Nhận việc") for tight top bars. */
  compact?: boolean;
  onChange?: (value: 'poster' | 'tasker') => void;
}
export declare function RoleSwitcher(props: RoleSwitcherProps): JSX.Element;

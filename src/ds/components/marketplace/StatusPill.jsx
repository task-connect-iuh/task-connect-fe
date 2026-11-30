import React from 'react';
import { Icon } from '../core/Icon.jsx';

export const PAYMENT_STATES = {
  PENDING: { label: 'Chờ thanh toán', icon: 'clock', fg: 'var(--state-pending)', bg: 'var(--state-pending-tint)' },
  HELD: { label: 'Đang tạm giữ', icon: 'lock', fg: 'var(--amber-700)', bg: 'var(--state-held-tint)', bd: 'var(--amber-300)' },
  RELEASED: { label: 'Đã giải ngân', icon: 'check-check', fg: 'var(--teal-700)', bg: 'var(--state-released-tint)' },
  REFUNDED: { label: 'Đã hoàn tiền', icon: 'undo-2', fg: 'var(--text-muted)', bg: 'var(--state-refunded-tint)' },
  FAILED: { label: 'Thanh toán thất bại', icon: 'octagon-alert', fg: 'var(--clay-500)', bg: 'var(--state-failed-tint)' },
  MATCHING: { label: 'Đang ghép việc', icon: 'radar', fg: 'var(--slate-500)', bg: 'var(--slate-100)' },
  BOOKED: { label: 'Đã đặt việc', icon: 'calendar-check', fg: 'var(--teal-700)', bg: 'var(--teal-50)' },
  IN_PROGRESS: { label: 'Đang làm', icon: 'loader', fg: 'var(--teal-700)', bg: 'var(--teal-100)' },
  COMPLETED: { label: 'Hoàn tất', icon: 'badge-check', fg: 'var(--amber-700)', bg: 'var(--amber-100)', bd: 'var(--amber-300)' },
  CANCELLED: { label: 'Đã huỷ', icon: 'x', fg: 'var(--text-muted)', bg: 'var(--paper-1)' },
  DISPUTED: { label: 'Đang khiếu nại', icon: 'gavel', fg: 'var(--clay-500)', bg: 'var(--clay-100)' }
};

/** The single vocabulary for booking + payment state. Never invent labels outside this map. */
export function StatusPill({ status = 'PENDING', label, size = 'md', style, ...rest }) {
  const s = PAYMENT_STATES[status] || PAYMENT_STATES.PENDING;
  const sm = size === 'sm';
  return (
    <span {...rest} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, padding: sm ? '3px 9px' : '5px 12px',
      background: s.bg, color: s.fg, border: `var(--bw-hair) solid ${s.bd || s.fg + '33'}`,
      borderRadius: 'var(--r-pill)', fontSize: sm ? 'var(--fs-xs)' : 'var(--fs-sm)',
      fontWeight: 'var(--fw-bold)', whiteSpace: 'nowrap', ...style
    }}><Icon name={s.icon} size={sm ? 13 : 15} />{label || s.label}</span>
  );
}

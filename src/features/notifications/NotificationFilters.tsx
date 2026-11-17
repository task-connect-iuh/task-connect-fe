import { Chip } from '@ds/components/core/Chip'
// Dropdown tuy bien cua app (giong o "Loai viec" o Tong quan), khong dung <select> goc cua @ds - yeu cau nguoi dung 2026-11-04.
import { Select } from '../../components/Select.tsx'
import { ROLE_FILTER_OPTIONS } from './useNotificationFeed.ts'
import type { NotificationQuickFilter, NotificationRoleFilter } from './useNotificationFeed.ts'

// Do rong dropdown vai tro - vua nhan dai nhat ("Đăng việc"/"Nhận việc"), khong keo gian het hang loc.
const ROLE_SELECT_WIDTH = 140

interface NotificationFiltersProps {
  roleFilter: NotificationRoleFilter
  onRoleChange: (value: NotificationRoleFilter) => void
  quickFilter: NotificationQuickFilter
  onToggleQuick: (value: Exclude<NotificationQuickFilter, 'none'>) => void
  unreadCount: number
  // Chi hien dropdown vai tro voi tai khoan co ca 2 vai tro (xem useHasBothRoles).
  showRoleFilter: boolean
}

/**
 * Hang loc thong bao dung chung giua flyout (NotificationPanel.tsx) va trang /thong-bao
 * (NotificationsPage.tsx) - yeu cau nguoi dung 2026-11-04: dropdown vai tro (Tat ca/Dang viec/Nhan
 * viec, mac dinh Tat ca) va 2 chip rieng "Chua doc"/"Tien" bat/tat, ket hop duoc voi dropdown.
 */
export function NotificationFilters({
  roleFilter, onRoleChange, quickFilter, onToggleQuick, unreadCount, showRoleFilter,
}: NotificationFiltersProps) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {showRoleFilter && (
        <div style={{ width: ROLE_SELECT_WIDTH }}>
          <Select
            size="sm"
            aria-label="Lọc theo vai trò"
            options={ROLE_FILTER_OPTIONS}
            value={roleFilter}
            onChange={(e) => onRoleChange(e.target.value as NotificationRoleFilter)}
          />
        </div>
      )}
      <Chip selected={quickFilter === 'unread'} onClick={() => onToggleQuick('unread')}>Chưa đọc {unreadCount}</Chip>
      <Chip selected={quickFilter === 'money'} onClick={() => onToggleQuick('money')}>Tiền</Chip>
    </div>
  )
}

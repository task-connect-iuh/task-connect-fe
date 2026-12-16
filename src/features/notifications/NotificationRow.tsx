import type { CSSProperties } from 'react'
import { Icon } from '@ds/components/core/Icon'
import { Tooltip } from '../../components/Tooltip.tsx'
import type { NotificationItemResponse } from '../../api/notifications.ts'
import { TYPE_ICON } from './notificationDisplay.ts'
import { formatDateTime } from '../../features/tasks/pages/MyTasksPage.tsx'

interface NotificationRowProps {
  item: NotificationItemResponse
  onClick: () => void
  // Hien icon vai tro "Dang viec"/"Nhan viec" - chi bat cho tai khoan co ca 2 vai tro (2026-11-04).
  showRoleTag?: boolean
}

// Cung nhan + icon voi RoleSwitcher (compact) o thanh tren de nguoi dung nhan ra ngay day la vai tro nao.
const ROLE_TAG = {
  POSTER: { label: 'Đăng việc', icon: 'clipboard-list' },
  TASKER: { label: 'Nhận việc', icon: 'hard-hat' },
} as const

const CLAMP_2_LINES: CSSProperties = {
  display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', overflowWrap: 'anywhere',
}

/**
 * 1 dong thong bao dung chung giua NotificationPanel.tsx (flyout canh chuong) va
 * NotificationsPage.tsx (trang /thong-bao day du) - ca 2 noi gop nhieu dong vao 1 khoi duy nhat,
 * ngan nhau bang duong ke hairline (class .tc-notif-row trong index.css) thay vi moi dong la 1
 * Card rieng co border/khoang cach nhu truoc.
 */
export function NotificationRow({ item, onClick, showRoleTag = false }: NotificationRowProps) {
  const toneClass = item.moneyRelated
    ? 'tc-notif-row--money'
    : item.read ? 'tc-notif-row--read' : 'tc-notif-row--unread'
  const roleTag = showRoleTag && item.recipientRole ? ROLE_TAG[item.recipientRole] : null

  return (
    <div className={`tc-notif-row ${toneClass}`} onClick={onClick}>
      <span style={{
        width: 36, height: 36, borderRadius: 'var(--r-md)', background: 'var(--bg-sunken)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
        color: item.moneyRelated ? 'var(--amber-700)' : 'var(--teal-700)',
      }}>
        <Icon name={TYPE_ICON[item.type]} size={18} />
      </span>
      <div className="flex-1">
        {/* Toi da 2 dong tieu de / 2 dong noi dung, qua thi "..." (yeu cau nguoi dung 2026-11-07) -
            tieu de co ten viec dai lam thong bao rat cao. title= de re chuot xem day du; bam vao
            thong bao van mo trang chi tiet. Mobile da gioi han tuong tu (NotificationsScreen.tsx). */}
        <p title={item.title} style={{ fontWeight: 'var(--fw-bold)', ...CLAMP_2_LINES }}>{item.title}</p>
        <p title={item.body} style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', ...CLAMP_2_LINES }}>{item.body}</p>
        <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: 'var(--sp-1)' }}>
          {/* Chi icon (yeu cau nguoi dung 2026-11-04, thay Badge co chu) - ten vai tro hien qua Tooltip khi re chuot. */}
          {roleTag && (
            <Tooltip label={roleTag.label}>
              <span
                role="img"
                aria-label={roleTag.label}
                style={{ display: 'inline-flex', color: 'var(--text-muted)' }}
              >
                <Icon name={roleTag.icon} size={14} />
              </span>
            </Tooltip>
          )}
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            {formatDateTime(item.createdAt)}
          </span>
        </div>
      </div>
      {!item.read && (
        <span style={{
          width: 8, height: 8, borderRadius: '50%', background: 'var(--brand)', flex: '0 0 auto', marginTop: 6,
        }} />
      )}
    </div>
  )
}

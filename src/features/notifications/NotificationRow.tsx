import { Icon } from '@ds/components/core/Icon'
import type { NotificationItemResponse } from '../../api/notifications.ts'
import { TYPE_ICON } from './notificationDisplay.ts'
import { formatDateTime } from '../../pages/MyTasksPage.tsx'

interface NotificationRowProps {
  item: NotificationItemResponse
  onClick: () => void
}

/**
 * 1 dong thong bao dung chung giua NotificationPanel.tsx (flyout canh chuong) va
 * NotificationsPage.tsx (trang /thong-bao day du) - ca 2 noi gop nhieu dong vao 1 khoi duy nhat,
 * ngan nhau bang duong ke hairline (class .tc-notif-row trong index.css) thay vi moi dong la 1
 * Card rieng co border/khoang cach nhu truoc.
 */
export function NotificationRow({ item, onClick }: NotificationRowProps) {
  const toneClass = item.moneyRelated
    ? 'tc-notif-row--money'
    : item.read ? 'tc-notif-row--read' : 'tc-notif-row--unread'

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
        <p style={{ fontWeight: 'var(--fw-bold)' }}>{item.title}</p>
        <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{item.body}</p>
        <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
          {formatDateTime(item.createdAt)}
        </p>
      </div>
      {!item.read && (
        <span style={{
          width: 8, height: 8, borderRadius: '50%', background: 'var(--brand)', flex: '0 0 auto', marginTop: 6,
        }} />
      )}
    </div>
  )
}

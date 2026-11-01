import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Chip } from '@ds/components/core/Chip'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { AppShell } from '../components/AppShell.tsx'
import type { NotificationItemResponse } from '../api/notifications.ts'
import { resolveNotificationTarget } from '../features/notifications/notificationDisplay.ts'
import { NotificationRow } from '../features/notifications/NotificationRow.tsx'
import { useNotificationFeed } from '../features/notifications/useNotificationFeed.ts'
import { useAuthStore } from '../stores/useAuthStore.ts'

// So dong moi lan tai - nut "Xem them thong bao" tai tiep trang ke (useNotificationFeed.loadMore).
const PAGE_SIZE = 20

/** Trang "Thong bao" (UC17) - trung tam thong bao ben vung, khac realtime push cua Chat (xem docs/adr/ADR-005). */
export function NotificationsPage() {
  const navigate = useNavigate()
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const {
    tab, setTab, visibleItems, unreadCount, loading, loadError, markRead, markAllRead,
    hasMore, loadingMore, loadMore,
  } = useNotificationFeed(PAGE_SIZE)

  const handleOpen = async (item: NotificationItemResponse) => {
    if (!item.read) await markRead(item.id)
    const target = await resolveNotificationTarget(item)
    if (target?.role && target.role !== activeRole) setActiveRole(target.role)
    if (target) navigate(target.path, { state: target.state })
  }

  return (
    <AppShell navValue="notifications" title="Thông báo" subtitle={`${unreadCount} thông báo chưa đọc`}>
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginBottom: 'var(--sp-4)' }}>
        <div className="flex gap-2 flex-wrap">
          <Chip selected={tab === 'all'} onClick={() => setTab('all')}>Tất cả</Chip>
          <Chip selected={tab === 'unread'} onClick={() => setTab('unread')}>Chưa đọc {unreadCount}</Chip>
          <Chip selected={tab === 'money'} onClick={() => setTab('money')}>Tiền</Chip>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            icon="check-check"
            onClick={markAllRead}
            style={{ borderRadius: 'var(--r-pill)' }}
          >
            Đánh dấu đã đọc hết
          </Button>
        )}
      </div>

      {!loading && visibleItems.length === 0 && (
        <EmptyState icon="bell" title="Chưa có thông báo nào">
          Các mốc quan trọng của công việc bạn đang theo dõi sẽ xuất hiện ở đây.
        </EmptyState>
      )}

      {visibleItems.length > 0 && (
        // Trang day du (khac flyout NotificationPanel.tsx) giu khoi vien 2px bo goc bao quanh
        // toan bo danh sach (yeu cau nguoi dung 2026-10-17: "giao dien tong the van giu border
        // xung quanh nhu cu") - cac dong ben trong van ngan nhau bang duong ke hairline
        // (.tc-notif-row trong index.css).
        <div style={{ border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-lg)', overflow: 'hidden' }}>
          {visibleItems.map((item) => (
            <NotificationRow key={item.id} item={item} onClick={() => handleOpen(item)} />
          ))}
        </div>
      )}

      {/* Tai them trang ke tiep - truoc day trang nay chi hien 20 dong dau du chip "Tat ca" dem tong that. */}
      {hasMore && !loading && (
        <div className="flex justify-center" style={{ marginTop: 'var(--sp-4)' }}>
          <Button variant="secondary" size="sm" icon="chevron-down" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Đang tải...' : tab === 'money' ? 'Tìm thêm thông báo cũ hơn' : 'Xem thêm thông báo'}
          </Button>
        </div>
      )}
    </AppShell>
  )
}

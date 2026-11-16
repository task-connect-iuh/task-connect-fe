import { Fragment } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { IconButton } from '@ds/components/core/IconButton'
import type { NotificationItemResponse } from '../../api/notifications.ts'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import { resolveNotificationTarget } from './notificationDisplay.ts'
import { NotificationFilters } from './NotificationFilters.tsx'
import { NotificationRow } from './NotificationRow.tsx'
import { useHasBothRoles, useNotificationFeed } from './useNotificationFeed.ts'

// Chi tai ve 1 trang gan nhat trong flyout nay (khac trang /thong-bao day du khong gioi han) -
// nhieu hon thi nguoi dung bam "Xem tat ca thong bao" de sang han trang day du thay vi cuon vo
// tan trong 1 khung nho canh chuong (quyet dinh nguoi dung, tranh phai lam infinite scroll phuc
// tap ngay trong flyout).
const RECENT_PAGE_SIZE = 20

/** "Hôm nay" / "Hôm qua" / "12/10/2026" - nhan nhom ngay cho danh sach trong flyout. */
function dayLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Hôm nay'
  if (date.toDateString() === yesterday.toDateString()) return 'Hôm qua'
  return date.toLocaleDateString('vi-VN')
}

/** Gom danh sach (da sap xep moi nhat truoc, nhu BE tra ve) thanh tung nhom theo ngay, giu nguyen thu tu. */
function groupByDay(items: NotificationItemResponse[]): Array<{ label: string; items: NotificationItemResponse[] }> {
  const groups: Array<{ label: string; items: NotificationItemResponse[] }> = []
  for (const item of items) {
    const label = dayLabel(item.createdAt)
    const current = groups[groups.length - 1]
    if (current && current.label === label) current.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}

interface NotificationPanelProps {
  onClose: () => void
}

/**
 * Flyout thong bao mo ngay canh chuong o AppShell.tsx (thay vi dieu huong thang sang /thong-bao
 * nhu truoc) - xem nhanh may thong bao gan nhat, bam vao 1 muc van dieu huong + danh dau da doc
 * y het trang day du, va co nut rieng de sang han trang /thong-bao (NotificationsPage.tsx) khi
 * can xem toan bo lich su. Component rieng ngoai @ds (DS chua co san Popover/Drawer) nhung van
 * chi dung token + component that cua DS, theo dung cach lam cua Tooltip.tsx.
 */
export function NotificationPanel({ onClose }: NotificationPanelProps) {
  const navigate = useNavigate()
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const {
    roleFilter, setRoleFilter, quickFilter, toggleQuickFilter,
    visibleItems, unreadCount, loading, loadError, markRead, markAllRead,
  } = useNotificationFeed(RECENT_PAGE_SIZE)
  const hasBothRoles = useHasBothRoles()

  const handleOpen = async (item: NotificationItemResponse) => {
    if (!item.read) await markRead(item.id)
    const target = await resolveNotificationTarget(item)
    if (target?.role && target.role !== activeRole) setActiveRole(target.role)
    onClose()
    if (target) navigate(target.path, { state: target.state })
  }

  const groups = groupByDay(visibleItems)

  return (
    <div
      role="dialog"
      aria-label="Thông báo"
      style={{
        // Neo co dinh vao goc phai man hinh (khong phu thuoc vi tri chuong trong header) va keo
        // dai gan het chieu cao vieweight (top/bottom cung mot khoang var(--sp-6)) - yeu cau nguoi
        // dung 2026-10-17 "sang goc phai luon, dai hon chiem gan het man hinh".
        position: 'fixed', top: 'var(--sp-6)', right: 'var(--sp-6)', bottom: 'var(--sp-6)',
        width: 440, maxWidth: 'calc(100vw - var(--sp-6) * 2)',
        display: 'flex', flexDirection: 'column',
        background: 'var(--surface-card)', border: 'var(--bw) solid var(--border)',
        borderRadius: 'var(--r-lg)', boxShadow: 'var(--shadow-overlay)',
        zIndex: 45, overflow: 'hidden', color: 'var(--text-body)',
      }}
    >
      <div style={{ padding: 'var(--sp-5) var(--sp-5) var(--sp-3)', flex: '0 0 auto' }}>
        <div className="flex items-start gap-3">
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0 }}>Thông báo</h3>
          </div>
          {unreadCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              icon="check-check"
              onClick={markAllRead}
              style={{ borderRadius: 'var(--r-pill)', border: 'none', flex: '0 0 auto' }}
            >
              Đánh dấu đã đọc hết
            </Button>
          )}
          <IconButton icon="x" label="Đóng" size="sm" onClick={onClose} style={{ margin: -6 }} />
        </div>

        <div style={{ marginTop: 'var(--sp-3)' }}>
          <NotificationFilters
            roleFilter={roleFilter}
            onRoleChange={setRoleFilter}
            quickFilter={quickFilter}
            onToggleQuick={toggleQuickFilter}
            unreadCount={unreadCount}
            showRoleFilter={hasBothRoles}
          />
        </div>
      </div>

      <div style={{ overflowY: 'auto', padding: 'var(--sp-3) 0', flex: '1 1 auto' }}>
        {loadError && (
          <div style={{ padding: '0 var(--sp-5)' }}>
            <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>
          </div>
        )}

        {!loading && !loadError && visibleItems.length === 0 && (
          <div style={{ padding: '0 var(--sp-5)' }}>
            <EmptyState icon="bell" title="Không có thông báo">
              {quickFilter === 'unread' ? 'Bạn đã đọc hết thông báo.' : 'Chưa có thông báo nào ở mục này.'}
            </EmptyState>
          </div>
        )}

        {/* Khong bao vien trai/phai quanh danh sach - khoi thong bao chiem full chieu ngang cua
            flyout, chi ngan cach giua cac thong bao bang duong ke hairline (.tc-notif-row trong
            index.css), khong phai 1 khoi co vien 4 canh nhu truoc (yeu cau nguoi dung 2026-10-17).
            <p> nhan ngay va NotificationRow la con truc tiep cua cung 1 cha qua Fragment de
            :last-child trong CSS nhan dung dong thong bao cuoi cung. */}
        {groups.map((group) => (
          <Fragment key={group.label}>
            <p style={{
              margin: 0, padding: 'var(--sp-2) var(--sp-5)', background: 'var(--bg-sunken)',
              fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--text-muted)',
              textTransform: 'uppercase', letterSpacing: '.04em',
            }}>
              {group.label} · {group.items.length} thông báo
            </p>
            {group.items.map((item) => (
              <NotificationRow key={item.id} item={item} onClick={() => handleOpen(item)} showRoleTag={hasBothRoles} />
            ))}
          </Fragment>
        ))}
      </div>

      <div style={{
        flex: '0 0 auto', padding: 'var(--sp-3) var(--sp-5)',
        borderTop: 'var(--bw) solid var(--border-subtle)', background: 'var(--bg-app)',
      }}>
        <Button
          variant="secondary"
          size="sm"
          icon="bell"
          block
          onClick={() => { onClose(); navigate('/thong-bao') }}
        >
          Xem tất cả thông báo
        </Button>
      </div>
    </div>
  )
}

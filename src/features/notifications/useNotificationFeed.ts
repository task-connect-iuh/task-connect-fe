import { useEffect, useState } from 'react'
import { ApiError } from '../../api/client.ts'
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/notifications.ts'
import type { NotificationItemResponse, PageResponse } from '../../api/notifications.ts'
import { useNotificationStore } from '../../stores/useNotificationStore.ts'

export type NotificationTab = 'all' | 'unread' | 'money'

/**
 * Logic tai du lieu + loc theo tab dung chung giua NotificationPanel.tsx (flyout) va
 * NotificationsPage.tsx (trang /thong-bao day du) - ca 2 noi deu can dung 3 tab giong nhau
 * (Tat ca/Chua doc/Tien) voi cung cach tinh so luong, tranh viet lai 2 lan roi lech nhau.
 * Tab "Tien" loc tren chinh danh sach cua tab "Tat ca" da tai (moneyRelated) - BE chua co filter
 * rieng cho nhom nay, xem notificationDisplay.ts.
 *
 * allPage luon duoc tai (nguon cho ca tab "Tat ca" lan "Tien"), unreadItems chi tai khi nguoi
 * dung thuc su bam sang tab "Chua doc" (lazy) vi so chua doc chinh xac da co san tu
 * useNotificationStore (cap nhat qua WebSocket), khong can goi API rieng chi de lay con so.
 */
export function useNotificationFeed(pageSize: number) {
  const [tab, setTabState] = useState<NotificationTab>('all')
  const [allPage, setAllPage] = useState<PageResponse<NotificationItemResponse> | null>(null)
  const [unreadItems, setUnreadItems] = useState<NotificationItemResponse[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const lastPush = useNotificationStore((state) => state.lastPush)

  const loadAll = () => {
    setLoading(true)
    setLoadError(null)
    listNotifications(false, 0, pageSize)
      .then(setAllPage)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông báo.'))
      .finally(() => setLoading(false))
  }

  const loadUnread = () => {
    setLoading(true)
    setLoadError(null)
    listNotifications(true, 0, pageSize)
      .then((response) => setUnreadItems(response.content))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông báo.'))
      .finally(() => setLoading(false))
  }

  // Tai ngay khi mount - luon can allPage, unreadItems chi tai khi nguoi dung bam sang tab do.
  useEffect(loadAll, [])

  // Co thong bao moi day ve trong luc dang mo (WebSocket, xem useAppShellSocket.ts) - lam moi
  // du lieu dang xem, khong bat nguoi dung F5 (quyet dinh nguoi dung "man hinh dang mo tu cap nhat").
  useEffect(() => {
    if (!lastPush) return
    loadAll()
    if (unreadItems !== null) loadUnread()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPush])

  const setTab = (value: NotificationTab) => {
    setTabState(value)
    if (value === 'unread' && unreadItems === null) loadUnread()
  }

  /** Danh dau 1 thong bao da doc - cap nhat ca 2 danh sach dang giu cuc bo + so badge toan cuc. */
  const markRead = async (id: string) => {
    try {
      await markNotificationRead(id)
      setAllPage((page) => page && { ...page, content: page.content.map((i) => (i.id === id ? { ...i, read: true } : i)) })
      setUnreadItems((items) => items && items.filter((i) => i.id !== id))
      const count = await getUnreadNotificationCount()
      useNotificationStore.getState().setUnreadCount(count)
    } catch {
      // Khong chan dieu huong neu danh dau doc that bai - thu lai se tu dong o lan mo sau.
    }
  }

  /** "Danh dau da doc het" cho toan bo tai khoan. */
  const markAllRead = async () => {
    try {
      await markAllNotificationsRead()
      setAllPage((page) => page && { ...page, content: page.content.map((i) => ({ ...i, read: true })) })
      setUnreadItems([])
      useNotificationStore.getState().setUnreadCount(0)
    } catch {
      // Lam lai duoc, khong can toast loi rieng cho thao tac nay.
    }
  }

  const allItems = allPage?.content ?? []
  const moneyItems = allItems.filter((item) => item.moneyRelated)
  const visibleItems = tab === 'all' ? allItems : tab === 'money' ? moneyItems : (unreadItems ?? [])
  const totalCount = allPage?.totalElements ?? 0

  return {
    tab, setTab, visibleItems, totalCount, unreadCount, moneyCount: moneyItems.length,
    loading, loadError, markRead, markAllRead,
  }
}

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
 * Gop trang dau vua tai lai (fresh) voi cac trang cu da tai them truoc do (prev) - giu nguyen
 * nhung dong cu nam ngoai trang dau de nguoi dung dang cuon xuong khong bi thu danh sach lai ve
 * 20 dong moi khi co push moi. Loai trung theo id vi dong cuoi trang dau cu co the da bi day
 * xuong trang sau khi co thong bao moi chen len dau.
 */
function mergeFirstPage(
  fresh: PageResponse<NotificationItemResponse>,
  prev: PageResponse<NotificationItemResponse> | null,
): PageResponse<NotificationItemResponse> {
  if (!prev || prev.page === 0) return fresh
  const freshIds = new Set(fresh.content.map((i) => i.id))
  const older = prev.content.slice(fresh.size).filter((i) => !freshIds.has(i.id))
  return { ...fresh, page: prev.page, content: [...fresh.content, ...older] }
}

/** Noi them 1 trang moi tai vao cuoi trang da co, loai trung theo id. */
function appendPage(
  next: PageResponse<NotificationItemResponse>,
  prev: PageResponse<NotificationItemResponse> | null,
): PageResponse<NotificationItemResponse> {
  if (!prev) return next
  const ids = new Set(prev.content.map((i) => i.id))
  return { ...next, content: [...prev.content, ...next.content.filter((i) => !ids.has(i.id))] }
}

/**
 * Logic tai du lieu + loc theo tab dung chung giua NotificationPanel.tsx (flyout) va
 * NotificationsPage.tsx (trang /thong-bao day du) - ca 2 noi deu can dung 3 tab giong nhau
 * (Tat ca/Chua doc/Tien) voi cung cach tinh so luong, tranh viet lai 2 lan roi lech nhau.
 * Tab "Tien" loc tren chinh danh sach cua tab "Tat ca" da tai (moneyRelated) - BE chua co filter
 * rieng cho nhom nay, xem notificationDisplay.ts.
 *
 * allPage luon duoc tai (nguon cho ca tab "Tat ca" lan "Tien"), unreadPage chi tai khi nguoi
 * dung thuc su bam sang tab "Chua doc" (lazy) vi so chua doc chinh xac da co san tu
 * useNotificationStore (cap nhat qua WebSocket), khong can goi API rieng chi de lay con so.
 *
 * loadMore() (them 2026-10-22, nguoi dung bao trang /thong-bao khong hien het thong bao - truoc
 * do chi tai 1 trang pageSize dong, chip "Tat ca N" dem tong that nhung danh sach dung o 20):
 * tai trang ke tiep cua feed dang xem (tab "Tien" tai them tu feed "Tat ca"). Flyout khong goi.
 */
export function useNotificationFeed(pageSize: number) {
  const [tab, setTabState] = useState<NotificationTab>('all')
  const [allPage, setAllPage] = useState<PageResponse<NotificationItemResponse> | null>(null)
  const [unreadPage, setUnreadPage] = useState<PageResponse<NotificationItemResponse> | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const lastPush = useNotificationStore((state) => state.lastPush)

  const loadAll = () => {
    setLoading(true)
    setLoadError(null)
    listNotifications(false, 0, pageSize)
      .then((fresh) => setAllPage((prev) => mergeFirstPage(fresh, prev)))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông báo.'))
      .finally(() => setLoading(false))
  }

  const loadUnread = () => {
    setLoading(true)
    setLoadError(null)
    listNotifications(true, 0, pageSize)
      .then((fresh) => setUnreadPage((prev) => mergeFirstPage(fresh, prev)))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông báo.'))
      .finally(() => setLoading(false))
  }

  // Tai ngay khi mount - luon can allPage, unreadPage chi tai khi nguoi dung bam sang tab do.
  useEffect(loadAll, [])

  // Co thong bao moi day ve trong luc dang mo (WebSocket, xem useAppShellSocket.ts) - lam moi
  // du lieu dang xem, khong bat nguoi dung F5 (quyet dinh nguoi dung "man hinh dang mo tu cap nhat").
  useEffect(() => {
    if (!lastPush) return
    loadAll()
    if (unreadPage !== null) loadUnread()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPush])

  const setTab = (value: NotificationTab) => {
    setTabState(value)
    if (value === 'unread' && unreadPage === null) loadUnread()
  }

  const currentPage = tab === 'unread' ? unreadPage : allPage
  const hasMore = !!currentPage && currentPage.page + 1 < currentPage.totalPages

  /** Tai trang ke tiep cua feed dang xem va noi vao cuoi danh sach. */
  const loadMore = () => {
    if (!currentPage || !hasMore || loadingMore) return
    const unreadOnly = tab === 'unread'
    setLoadingMore(true)
    listNotifications(unreadOnly, currentPage.page + 1, pageSize)
      .then((next) => (unreadOnly ? setUnreadPage : setAllPage)((prev) => appendPage(next, prev)))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải thêm được thông báo.'))
      .finally(() => setLoadingMore(false))
  }

  /** Danh dau 1 thong bao da doc - cap nhat ca 2 danh sach dang giu cuc bo + so badge toan cuc. */
  const markRead = async (id: string) => {
    try {
      await markNotificationRead(id)
      setAllPage((page) => page && { ...page, content: page.content.map((i) => (i.id === id ? { ...i, read: true } : i)) })
      setUnreadPage((page) => page && { ...page, content: page.content.filter((i) => i.id !== id) })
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
      setUnreadPage((page) => page && { ...page, content: [], totalElements: 0, totalPages: 0 })
      useNotificationStore.getState().setUnreadCount(0)
    } catch {
      // Lam lai duoc, khong can toast loi rieng cho thao tac nay.
    }
  }

  const allItems = allPage?.content ?? []
  const moneyItems = allItems.filter((item) => item.moneyRelated)
  const visibleItems = tab === 'all' ? allItems : tab === 'money' ? moneyItems : (unreadPage?.content ?? [])
  const totalCount = allPage?.totalElements ?? 0

  return {
    tab, setTab, visibleItems, totalCount, unreadCount, moneyCount: moneyItems.length,
    loading, loadError, markRead, markAllRead, hasMore, loadingMore, loadMore,
  }
}

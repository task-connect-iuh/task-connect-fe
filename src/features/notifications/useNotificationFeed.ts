import { useEffect, useState } from 'react'
import { ApiError } from '../../api/client.ts'
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/notifications.ts'
import type { NotificationItemResponse, NotificationRecipientRole, PageResponse } from '../../api/notifications.ts'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import { useNotificationStore } from '../../stores/useNotificationStore.ts'

/**
 * Tai khoan dang dang nhap co ca vai tro Poster lan Tasker khong - chi khi do moi hien icon vai tro
 * tren tung thong bao va dropdown vai tro (tai khoan 1 vai tro khong can, chi them nhieu).
 */
export function useHasBothRoles(): boolean {
  return useAuthStore((state) => {
    const roles = state.session?.account.roles ?? []
    return roles.includes('poster') && roles.includes('tasker')
  })
}

// Dropdown vai tro (2026-11-04, yeu cau nguoi dung): Tat ca / Dang viec / Nhan viec.
export type NotificationRoleFilter = 'all' | 'poster' | 'tasker'

// Chip loc nhanh nam rieng canh dropdown - bat/tat, toi da 1 chip dang chon; 'none' = khong loc them.
export type NotificationQuickFilter = 'none' | 'unread' | 'money'

/** Lua chon cua dropdown vai tro - dung chung giua flyout va trang /thong-bao. */
export const ROLE_FILTER_OPTIONS: Array<{ value: NotificationRoleFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'poster', label: 'Đăng việc' },
  { value: 'tasker', label: 'Nhận việc' },
]

type Page = PageResponse<NotificationItemResponse>

// 1 feed that tren BE = 1 cap (vai tro, chi chua doc) - vd "poster|unread". Chip "Tien" khong co feed
// rieng (BE chua co filter), loc tren feed khong-chi-chua-doc cua cung vai tro.
type FeedKey = `${NotificationRoleFilter}|${'any' | 'unread'}`

/** Feed nao cung cap du lieu cho to hop bo loc dang chon. */
function feedOf(role: NotificationRoleFilter, quick: NotificationQuickFilter): FeedKey {
  return `${role}|${quick === 'unread' ? 'unread' : 'any'}`
}

/** Goi dung API cho 1 feed: readAt loc qua unreadOnly, vai tro loc qua ?role= o BE. */
function fetchFeed(key: FeedKey, page: number, pageSize: number): Promise<Page> {
  const [role, read] = key.split('|') as [NotificationRoleFilter, 'any' | 'unread']
  const apiRole: NotificationRecipientRole | undefined = role === 'poster' ? 'POSTER' : role === 'tasker' ? 'TASKER' : undefined
  return listNotifications(read === 'unread', page, pageSize, apiRole)
}

/**
 * Gop trang dau vua tai lai (fresh) voi cac trang cu da tai them truoc do (prev) - giu nguyen
 * nhung dong cu nam ngoai trang dau de nguoi dung dang cuon xuong khong bi thu danh sach lai ve
 * 20 dong moi khi co push moi. Loai trung theo id vi dong cuoi trang dau cu co the da bi day
 * xuong trang sau khi co thong bao moi chen len dau.
 */
function mergeFirstPage(fresh: Page, prev: Page | undefined): Page {
  if (!prev || prev.page === 0) return fresh
  const freshIds = new Set(fresh.content.map((i) => i.id))
  const older = prev.content.slice(fresh.size).filter((i) => !freshIds.has(i.id))
  return { ...fresh, page: prev.page, content: [...fresh.content, ...older] }
}

/** Noi them 1 trang moi tai vao cuoi trang da co, loai trung theo id. */
function appendPage(next: Page, prev: Page | undefined): Page {
  if (!prev) return next
  const ids = new Set(prev.content.map((i) => i.id))
  return { ...next, content: [...prev.content, ...next.content.filter((i) => !ids.has(i.id))] }
}

/**
 * Logic tai du lieu + loc dung chung giua NotificationPanel.tsx (flyout), NotificationsPage.tsx
 * (trang /thong-bao day du) va OverviewPage.tsx. Bo loc gom 2 truc doc lap (2026-11-04, yeu cau
 * nguoi dung): dropdown vai tro (Tat ca/Dang viec/Nhan viec, loc o BE qua ?role=) va 2 chip rieng
 * "Chua doc"/"Tien" bat/tat (Chua doc loc o BE, Tien loc tren danh sach da tai vi BE chua co filter).
 * Moi to hop (vai tro, chua doc) la 1 feed rieng, chi tai khi nguoi dung chon toi (lazy); feed
 * "Tat ca|any" luon duoc tai ngay khi mount.
 *
 * loadMore() (them 2026-10-22, nguoi dung bao trang /thong-bao khong hien het thong bao - truoc
 * do chi tai 1 trang pageSize dong, chip "Tat ca N" dem tong that nhung danh sach dung o 20):
 * tai trang ke tiep cua feed dang xem. Flyout khong goi.
 */
export function useNotificationFeed(pageSize: number) {
  const [roleFilter, setRoleFilterState] = useState<NotificationRoleFilter>('all')
  const [quickFilter, setQuickFilterState] = useState<NotificationQuickFilter>('none')
  const [pages, setPages] = useState<Partial<Record<FeedKey, Page>>>({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const lastPush = useNotificationStore((state) => state.lastPush)

  /** Tai lai trang dau cua 1 feed va gop voi cac trang cu da tai. */
  const loadFeed = (key: FeedKey) => {
    setLoading(true)
    setLoadError(null)
    fetchFeed(key, 0, pageSize)
      .then((fresh) => setPages((prev) => ({ ...prev, [key]: mergeFirstPage(fresh, prev[key]) })))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông báo.'))
      .finally(() => setLoading(false))
  }

  // Tai ngay khi mount feed mac dinh (Tat ca, khong loc them).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => loadFeed('all|any'), [])

  // Co thong bao moi day ve trong luc dang mo (WebSocket, xem useAppShellSocket.ts) - lam moi
  // moi feed da tai, khong bat nguoi dung F5 (quyet dinh nguoi dung "man hinh dang mo tu cap nhat").
  useEffect(() => {
    if (!lastPush) return
    for (const key of Object.keys(pages) as FeedKey[]) loadFeed(key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPush])

  /** Tai feed cua to hop bo loc moi neu chua tung tai. */
  const ensureFeed = (role: NotificationRoleFilter, quick: NotificationQuickFilter) => {
    const key = feedOf(role, quick)
    if (!pages[key]) loadFeed(key)
  }

  /** Doi lua chon dropdown vai tro, giu nguyen chip dang bat. */
  const setRoleFilter = (value: NotificationRoleFilter) => {
    setRoleFilterState(value)
    ensureFeed(value, quickFilter)
  }

  /** Bat 1 chip ("Chua doc"/"Tien"), bam lai chip dang bat thi tat. */
  const toggleQuickFilter = (value: Exclude<NotificationQuickFilter, 'none'>) => {
    const next: NotificationQuickFilter = quickFilter === value ? 'none' : value
    setQuickFilterState(next)
    ensureFeed(roleFilter, next)
  }

  const currentKey = feedOf(roleFilter, quickFilter)
  const currentPage = pages[currentKey]
  const hasMore = !!currentPage && currentPage.page + 1 < currentPage.totalPages

  /** Tai trang ke tiep cua feed dang xem va noi vao cuoi danh sach. */
  const loadMore = () => {
    if (!currentPage || !hasMore || loadingMore) return
    const key = currentKey
    setLoadingMore(true)
    fetchFeed(key, currentPage.page + 1, pageSize)
      .then((next) => setPages((prev) => ({ ...prev, [key]: appendPage(next, prev[key]) })))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải thêm được thông báo.'))
      .finally(() => setLoadingMore(false))
  }

  /** Ap 1 bien doi len moi feed da tai - feed chi-chua-doc dung bien doi rieng (bo dong thay vi danh dau). */
  const updateFeeds = (
    readFn: (content: NotificationItemResponse[]) => NotificationItemResponse[],
    unreadFn: (content: NotificationItemResponse[]) => NotificationItemResponse[],
  ) => {
    setPages((prev) => {
      const next: Partial<Record<FeedKey, Page>> = {}
      for (const key of Object.keys(prev) as FeedKey[]) {
        const page = prev[key]
        if (page) next[key] = { ...page, content: key.endsWith('|unread') ? unreadFn(page.content) : readFn(page.content) }
      }
      return next
    })
  }

  /** Danh dau 1 thong bao da doc - cap nhat moi feed dang giu cuc bo + so badge toan cuc. */
  const markRead = async (id: string) => {
    try {
      await markNotificationRead(id)
      updateFeeds(
        (content) => content.map((i) => (i.id === id ? { ...i, read: true } : i)),
        (content) => content.filter((i) => i.id !== id),
      )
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
      updateFeeds((content) => content.map((i) => ({ ...i, read: true })), () => [])
      setPages((prev) => {
        const next = { ...prev }
        for (const key of Object.keys(next) as FeedKey[]) {
          const page = next[key]
          if (page && key.endsWith('|unread')) next[key] = { ...page, totalElements: 0, totalPages: 0 }
        }
        return next
      })
      useNotificationStore.getState().setUnreadCount(0)
    } catch {
      // Lam lai duoc, khong can toast loi rieng cho thao tac nay.
    }
  }

  const feedItems = currentPage?.content ?? []
  const visibleItems = quickFilter === 'money' ? feedItems.filter((item) => item.moneyRelated) : feedItems
  const totalCount = pages['all|any']?.totalElements ?? 0

  return {
    roleFilter, setRoleFilter, quickFilter, toggleQuickFilter,
    visibleItems, totalCount, unreadCount,
    loading, loadError, markRead, markAllRead, hasMore, loadingMore, loadMore,
  }
}

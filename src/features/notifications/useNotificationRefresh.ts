import { useEffect, useRef } from 'react'
import type { NotificationType } from '../../api/notifications.ts'
import { useNotificationStore } from '../../stores/useNotificationStore.ts'

/**
 * Goi onRefresh moi khi co 1 push thong bao (WebSocket, xem useAppShellSocket.ts) thuoc dung tap
 * `types` - de man hinh dang mo tu tai lai du lieu ma khong bat nguoi dung F5 (2026-10-28, yeu cau
 * nguoi dung: man hinh KYC/Ky nang/Viec cua toi tu cap nhat khi Admin hoac ben kia vua thao tac).
 * `taskId` tuy chon: truyen vao thi chi tai lai khi push mang dung taskId do (man chi tiet 1 viec);
 * bo qua thi tai lai voi moi push thuoc `types` (man khong gan voi 1 task, vd KYC/Ky nang/danh sach).
 * onRefresh duoc giu qua ref nen luon goi ban moi nhat ma khong bat effect chay lai theo moi lan render.
 */
export function useNotificationRefresh(
  types: ReadonlySet<NotificationType>,
  onRefresh: () => void,
  taskId?: string,
) {
  const lastPush = useNotificationStore((state) => state.lastPush)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    if (!lastPush || !types.has(lastPush.type)) return
    if (taskId !== undefined && lastPush.taskId !== taskId) return
    onRefreshRef.current()
    // Chi phan ung voi push MOI - types/taskId on dinh trong vong doi man hinh, khong dua vao deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPush])
}

import { useEffect, useState } from 'react'
import { getTaskerFits } from '../../api/matching.ts'
import type { TaskerFit } from '../../api/matching.ts'

/**
 * Tai do khop (tinh theo luat o backend, 1 lan goi cho ca danh sach) cua cac Tasker voi mot cong viec - dung cho thanh "N% khop
 * ky nang" tren the ung vien (TaskerFitBar). Tra ve Map taskerId -> TaskerFit; rong khi dang tai hoac loi (the khong hien thanh,
 * phan con lai cua trang van binh thuong). Chi goi lai khi tap Tasker thay doi.
 */
export function useTaskerFits(taskId: string | undefined, taskerIds: string[] | undefined): Map<string, TaskerFit> {
  const [fits, setFits] = useState<Map<string, TaskerFit>>(new Map())
  const key = taskerIds ? [...new Set(taskerIds)].sort().join(',') : ''

  useEffect(() => {
    if (!taskId || !key) return
    let cancelled = false
    getTaskerFits(taskId, key.split(','))
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204.
      .then((list) => { if (!cancelled) setFits(new Map((list ?? []).map((fit) => [fit.taskerId, fit]))) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [taskId, key])

  return fits
}

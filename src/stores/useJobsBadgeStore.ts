import { create } from 'zustand'

// Badge "Cần bạn xử lý" cho muc nav "Viec cua toi" (ca Poster lan Tasker, dung chung 1 so vi
// AppShell.tsx chi render 1 badge cho value "jobs") - mirror useChatInboxStore.ts: AppShell tu
// fetch va ghi vao day moi lan mount/doi role/co thong bao moi (xem AppShell.tsx), KHONG phai
// trang MyTasksPage.tsx/TaskerJobsPage.tsx ghi vao, de badge dung ca khi dang o trang khac.
interface JobsBadgeState {
  needsActionCount: number
  setNeedsActionCount: (count: number) => void
}

export const useJobsBadgeStore = create<JobsBadgeState>((set) => ({
  needsActionCount: 0,
  setNeedsActionCount: (count) => set({ needsActionCount: count }),
}))

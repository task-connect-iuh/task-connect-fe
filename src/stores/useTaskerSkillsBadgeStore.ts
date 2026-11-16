import { create } from 'zustand'
import type { TaskerSkillResponse } from '../api/users.ts'

// Danh sach ky nang cua chinh Tasker, chi dung cho cham "!" tren tab "Hồ sơ" o AppShell.tsx -
// mirror useJobsBadgeStore.ts: AppShell tu fetch moi lan mount/co push CERTIFICATION_*, va
// TaskerSkillsPage.tsx ghi de sau moi lan tai lai (vua nop/huy chung chi) de cham doi ngay.
// Tach store (khong de state cuc bo trong AppShell) vi AppShell remount moi lan chuyen trang,
// state cuc bo se reset ve rong lam cham nhap nhay.
interface TaskerSkillsBadgeState {
  /** null = chua tai lan nao (khong hien cham, tranh bao sai luc dang tai). */
  skills: TaskerSkillResponse[] | null
  setSkills: (skills: TaskerSkillResponse[] | null) => void
}

export const useTaskerSkillsBadgeStore = create<TaskerSkillsBadgeState>((set) => ({
  skills: null,
  setSkills: (skills) => set({ skills }),
}))

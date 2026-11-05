import { create } from 'zustand'

// Badge so khieu nai dang mo (NEGOTIATING/ARBITRATION) cho muc nav "Khieu nai" - mirror
// useJobsBadgeStore.ts: AppShell.tsx tu fetch (listComplaintsAsPoster/AsTasker theo activeRole)
// va ghi vao day moi lan mount/doi role/co thong bao moi, KHONG phai trang khieu nai tu ghi.
interface ComplaintBadgeState {
  openCount: number
  setOpenCount: (count: number) => void
}

export const useComplaintBadgeStore = create<ComplaintBadgeState>((set) => ({
  openCount: 0,
  setOpenCount: (count) => set({ openCount: count }),
}))

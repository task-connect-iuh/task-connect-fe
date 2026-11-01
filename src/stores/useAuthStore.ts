import { create } from 'zustand'
import type { AccountRole, AccountStatus, TokenResponse } from '../api/auth.ts'

// 3 vai tro theo dung tu vung nghiep vu, xem 01-domain-glossary.md.
export type Role = 'poster' | 'tasker' | 'admin'

export interface Session {
  accessToken: string
  account: {
    id: string
    status: AccountStatus
    roles: Role[]
  }
}

interface AuthState {
  session: Session | null
  activeRole: Role | null
  // true sau khi da thu xoay vong phien qua cookie refresh_token luc app khoi dong
  // (thanh cong hay that bai deu tinh la xong) - dung de RoleGuard khong redirect
  // nham ve /dang-nhap trong luc con dang kiem tra phien cu con hieu luc hay khong.
  hydrated: boolean
  // true khi apiFetch tu dong dang xuat vi access token het han va refresh token
  // (cookie) cung khong con hieu luc - RoleGuard doc co nay de bao cho user biet ly do
  // bi day ve /dang-nhap, thay vi im lang nhu logout thuong. Duoc reset ve false ngay khi
  // co session moi (setSession) hoac logout thu cong, xem apiFetch trong api/client.ts.
  sessionExpired: boolean
  // true tu gia tri TokenResponse.needsPhoneVerification cua lan cap token gan nhat (dang
  // nhap, Google, hoac vong xoay refresh ngam) toi khi PhoneVerificationGatePage xac minh
  // xong (khong con duong "Bo qua"). Ca GuestGuard (redirect nguoi vua dang nhap) va
  // RoleGuard (chan moi trang con lai trong luc da dang nhap) doc co nay de bat buoc xac
  // minh SDT truoc khi vao he thong, xem GuestGuard.tsx/RoleGuard.tsx. Khong the chi dua vao
  // navigate() ngay sau setSession(): setSession() tu kich cac guard re-render TRUOC khi
  // navigate() kip doi route, guard dang bao boc route cu co the tu redirect nham di truoc
  // khi navigate() con lai kip chay.
  needsPhoneVerification: boolean
  setSession: (session: Session | null, activeRole?: Role, needsPhoneVerification?: boolean) => void
  setActiveRole: (activeRole: Role) => void
  clearPhoneVerificationGate: () => void
  setHydrated: () => void
  // Cap nhat lac quan status sau khi verify-email thanh cong - endpoint do tra Void,
  // khong tra TokenResponse moi, nhung ta biet chac status backend da chuyen ACTIVE.
  setAccountStatus: (status: AccountStatus) => void
  logout: () => void
  expireSession: () => void
}

const ROLE_MAP: Record<AccountRole, Role> = {
  TASK_POSTER: 'poster',
  TASKER: 'tasker',
  ADMIN: 'admin',
}

// Nho vai tro dang xem (Poster/Tasker) cua TUNG tai khoan, song qua F5, dong tab va ca
// dang xuat/dang nhap lai. Day khong phai du lieu nghiep vu (token, so du...) - chi la mot
// tuy chon giao dien giong theme, thuoc dung ngoai le cho phep cua 21-react-frontend.md
// ("Cam localStorage luu du lieu nghiep vu. Chi dung cho lua chon giao dien nhu theme").
// Khoa theo accountId de nhieu tai khoan dung chung mot trinh duyet khong lan vai tro cua
// nhau, va KHONG bi xoa luc logout()/expireSession() - do chinh la diem cua tinh nang.
const ACTIVE_ROLE_STORAGE_PREFIX = 'tc-active-role:'

function persistActiveRole(accountId: string | undefined, role: Role | null) {
  if (!accountId || !role) return
  try {
    localStorage.setItem(ACTIVE_ROLE_STORAGE_PREFIX + accountId, role)
  } catch {
    // localStorage co the bi chan (che do rieng tu nghiem ngat) - bo qua, khong lam gian
    // doan luong dang nhap chi vi mot tuy chon UI khong luu duoc.
  }
}

/** Doc vai tro da luu cua tai khoan nay, chi tra ve neu tai khoan van con giu vai tro do (vd vai tro bi thu hoi thi roi ve mac dinh). */
function readPersistedActiveRole(session: Session): Role | null {
  try {
    const stored = localStorage.getItem(ACTIVE_ROLE_STORAGE_PREFIX + session.account.id)
    return stored === 'poster' || stored === 'tasker' || stored === 'admin'
      ? (session.account.roles.includes(stored) ? stored : null)
      : null
  } catch {
    return null
  }
}

/** Chuyen TokenResponse tu backend thanh Session dung trong store. */
export function sessionFromTokenResponse(tokens: TokenResponse): Session {
  return {
    accessToken: tokens.accessToken,
    account: {
      id: tokens.accountId,
      status: tokens.status,
      roles: tokens.roles.map((role) => ROLE_MAP[role]),
    },
  }
}

// Phien dang nhap va vai tro dang hoat dong, dung chung nhieu man hinh.
// Khong luu localStorage (cam theo 21-react-frontend.md) - chi giu accessToken trong bo
// nho. Refresh token song trong cookie httpOnly (xem api/auth.ts refresh()), AuthBootstrap
// goi lai khi app khoi dong de phuc hoi Session qua lan tai lai trang.
export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  activeRole: null,
  hydrated: false,
  sessionExpired: false,
  needsPhoneVerification: false,

  setSession: (session, activeRole, needsPhoneVerification) => {
    // Thu tu uu tien: (1) activeRole truyen vao tu ben ngoai (refreshSession trong
    // api/client.ts giu nguyen vai tro dang co giua phien), (2) vai tro da nho cua tai khoan
    // nay tu lan dung truoc (qua F5, dang xuat/dang nhap lai), (3) mac dinh Poster (quyet dinh
    // da chot) - chi roi ve roles[0] khi tai khoan khong co Poster (vd tai khoan Admin).
    const resolvedRole = activeRole
      ?? (session ? readPersistedActiveRole(session) : null)
      ?? (session?.account.roles.includes('poster') ? 'poster' : session?.account.roles[0])
      ?? null
    persistActiveRole(session?.account.id, resolvedRole)
    set({ session, activeRole: resolvedRole, sessionExpired: false, needsPhoneVerification: !!needsPhoneVerification })
  },

  setActiveRole: (activeRole) => {
    persistActiveRole(useAuthStore.getState().session?.account.id, activeRole)
    set({ activeRole })
  },
  clearPhoneVerificationGate: () => set({ needsPhoneVerification: false }),
  setHydrated: () => set({ hydrated: true }),

  setAccountStatus: (status) => set((state) => (
    state.session ? { session: { ...state.session, account: { ...state.session.account, status } } } : {}
  )),

  // Co y KHONG xoa vai tro da nho (xem persistActiveRole) de lan dang nhap sau van vao dung vai tro cu.
  logout: () => set({ session: null, activeRole: null, sessionExpired: false, needsPhoneVerification: false }),

  expireSession: () => set({ session: null, activeRole: null, sessionExpired: true, needsPhoneVerification: false }),
}))

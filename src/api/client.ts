import { sessionFromTokenResponse, useAuthStore } from '../stores/useAuthStore.ts'
import type { TokenResponse } from './auth.ts'

// Luon goi duong dan tuong doi (same-origin) de refresh_token cookie (httpOnly,
// SameSite=None) khong bi trinh duyet coi la third-party cookie va chan luu. Request
// duoc proxy sang backend thuc (Railway) qua Rewrite Rule cua Render (production) hoac
// qua server.proxy cua Vite (npm run dev) - xem vite.config.ts. Khong con doc tu
// VITE_API_BASE_URL.
const BASE_URL = '/api/v1'

// Ma loi JwtAuthenticationEntryPoint tra ve khi access token thieu/sai/het han
// (security/JwtAuthenticationEntryPoint.java) - rieng biet voi AUTH-401-INVALID_CREDENTIALS
// (sai mat khau luc login) hay AUTH-401-INVALID_REFRESH_TOKEN (refresh token het han), nen
// dung de nhan dien dung tinh huong "can xoay vong access token", tranh goi refresh nham.
const ACCESS_TOKEN_EXPIRED_CODE = 'COMMON-401-UNAUTHENTICATED'
const REFRESH_PATH = '/auth/refresh'

// Phan biet cookie refresh_token voi task-connect-admin (cung goi chung backend nay, cung
// origin luc dev lan production) - thieu header nay backend mac dinh coi la "client", nhung
// gan tuong minh de an toan neu default doi sau nay. Xem AuthController.java (APP_HEADER).
const APP_HEADER = { 'X-App': 'client' }

interface ApiEnvelope<T> {
  success: boolean
  data?: T
  message?: string
  errorCode?: string
  code?: string
  timestamp?: string
}

// Gop cac 401 xay ra cung luc (vd nhieu request song song) thanh 1 lan goi /auth/refresh
// duy nhat, tranh xoay vong kep lam invalidate lan nhau.
let refreshPromise: Promise<boolean> | null = null

/** Goi POST /auth/refresh bang cookie httpOnly, cap nhat session moi vao store neu thanh cong. */
function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(BASE_URL + REFRESH_PATH, { method: 'POST', credentials: 'include', headers: APP_HEADER })
      .then(async (response) => {
        if (!response.ok) return false
        const payload: ApiEnvelope<TokenResponse> | null = await response.json().catch(() => null)
        if (!payload?.success || !payload.data) return false
        // Giu nguyen vai tro dang xem hien tai (Poster/Tasker) - day la xoay vong am tham
        // giua luc nguoi dung dang thao tac (access token het han giua chung), khac
        // AuthBootstrap luc khoi dong trang: khong truyen activeRole se khien setSession()
        // tu roi ve mac dinh Poster, dang thao tac o trang gioi han Tasker se bi RoleGuard
        // day di ngay lap tuc.
        const currentRole = useAuthStore.getState().activeRole
        // Truyen needsPhoneVerification tu TokenResponse: giu dung trang thai gate ngay ca
        // qua vong xoay am tham nay, xem useAuthStore.ts.
        useAuthStore.getState().setSession(sessionFromTokenResponse(payload.data), currentRole ?? undefined, payload.data.needsPhoneVerification)
        return true
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

/**
 * Loi API chuan hoa tu ApiResponse cua backend (common/response/ApiResponse.java,
 * xem 16-api-contract.md): { success:false, message, data, errorCode, timestamp }.
 * Khong co field "details" rieng - chi tiet loi (vd loi validate tung truong) nam
 * chung trong "data", cung cho voi du lieu tra ve luc thanh cong.
 */
export class ApiError extends Error {
  code?: string
  details?: unknown

  constructor(message: string, code?: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
  }
}

interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  method?: string
  body?: unknown
}

/**
 * Goi mot endpoint REST, tu dinh JWT va cookie refresh token, tra ve truong "data" da mo ApiResponse.
 * Neu access token het han giua chung (loi ACCESS_TOKEN_EXPIRED_CODE), tu xoay vong qua
 * refresh token roi thu lai request 1 lan - user khong bi van ra loi vo ly do dang lam viec.
 * _retried chi danh cho lan goi lai noi bo, khong dung tu ben ngoai.
 */
export async function apiFetch<T = unknown>(path: string, { method = 'GET', body, headers, ...rest }: ApiFetchOptions = {}, _retried = false): Promise<T> {
  const accessToken = useAuthStore.getState().session?.accessToken

  const response = await fetch(BASE_URL + path, {
    method,
    credentials: 'include', // gui cookie httpOnly chua refresh token
    headers: {
      'Content-Type': 'application/json',
      ...APP_HEADER,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  })

  // 204 No Content khong co body de parse.
  const payload: ApiEnvelope<T> | null = response.status === 204
    ? null
    : await response.json().catch(() => null)

  // Chi thu refresh khi dang co session (tuc la vua co access token nhung bi tu choi) -
  // goi cac endpoint bao ve luc chua dang nhap thi khong co gi de xoay vong, khong nen
  // dat sessionExpired=true oan (se lam LoginPage hien nham thong bao "het phien").
  if (response.status === 401 && !_retried && payload?.errorCode === ACCESS_TOKEN_EXPIRED_CODE && useAuthStore.getState().session) {
    const refreshed = await refreshSession()
    if (refreshed) {
      return apiFetch<T>(path, { method, body, headers, ...rest }, true)
    }
    useAuthStore.getState().expireSession()
  }

  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.message || `Yeu cau that bai (HTTP ${response.status}).`,
      payload?.errorCode || payload?.code,
      payload?.data, // backend nhet chi tiet loi vao chinh field "data", khong co "details" rieng
    )
  }

  // Khong "?? payload" (fallback ve nguyen envelope) - "data" co the HOP LE la null (vd GET
  // .../reschedule-proposals/pending khi khong co de xuat nao dang cho, hay markChannelRead tra
  // ApiResponse.ok(null)). "?? payload" truoc day bien moi lan data=null thanh tra ve nguyen
  // envelope {success,data,message,...} thay vi null - phat hien 2026-10-18 khi 1 object gia
  // (khong proposedTime/senderAccountId) bi hieu nham la "de xuat dang cho" o PostAssignmentFlow.tsx.
  return payload?.data as T
}

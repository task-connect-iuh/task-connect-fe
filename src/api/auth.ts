import { apiFetch } from './client.ts'

// Khop dung enum that cua backend, xem vn.taskconnect.auth.api.AccountRole/AccountStatus.
export type AccountRole = 'TASK_POSTER' | 'TASKER' | 'ADMIN'
export type AccountStatus = 'UNVERIFIED' | 'ACTIVE' | 'LOCKED' | 'SUSPENDED'

/** Khop TokenResponse that - refreshToken khong nam trong body (JsonIgnore, chi qua cookie httpOnly). */
export interface TokenResponse {
  accessToken: string
  tokenType: string
  expiresInSeconds: number
  accountId: string
  status: AccountStatus
  roles: AccountRole[]
  /** true khi tai khoan nay CHUA xac minh so dien thoai - tinh lai tu dau tren MOI lan cap
   *  token (dang nhap, Google, refresh ngam), khong con la tin hieu mot-lan-duy-nhat. Dung de
   *  dieu huong/chan sang man xac minh so dien thoai bat buoc, xem postLoginRedirect.ts va
   *  RoleGuard.tsx. */
  needsPhoneVerification: boolean
}

export interface RegisterPayload {
  fullName: string
  email: string
  password: string
  confirmPassword: string
  roles: AccountRole[]
}

/** email: email HOAC so dien thoai dang dia phuong (0xxxxxxxxx) - backend tu nhan dien dang nao, xem LoginRequest.java. */
export interface LoginPayload {
  email: string
  password: string
}

/** register() khong con tra token - tai khoan moi tao la UNVERIFIED, phai xac minh OTP
 *  roi tu dang nhap that qua login() (backend chan hoan toan login khi UNVERIFIED). */
export function register(payload: RegisterPayload) {
  return apiFetch<void>('/auth/register', { method: 'POST', body: payload })
}

/** Tra ve tu /auth/login khi tai khoan bat xac thuc hai lop qua email - chua co token, phai nhap OTP (V109). */
export interface TwoFactorChallengeResponse {
  twoFactorRequired: true
  challengeToken: string
  maskedEmail: string
  expiresInSeconds: number
  resendCooldownSeconds: number
}

/** Phan biet ket qua login(): co token ngay, hay can buoc 2 nhap OTP email. */
export function isTwoFactorChallenge(result: TokenResponse | TwoFactorChallengeResponse): result is TwoFactorChallengeResponse {
  return (result as TwoFactorChallengeResponse).twoFactorRequired === true
}

export function login(payload: LoginPayload) {
  return apiFetch<TokenResponse | TwoFactorChallengeResponse>('/auth/login', { method: 'POST', body: payload })
}

/** Buoc 2 dang nhap: doi challengeToken + OTP 6 so gui qua email lay token that. */
export function verifyLoginOtp(challengeToken: string, otp: string) {
  return apiFetch<TokenResponse>('/auth/login/two-factor', { method: 'POST', body: { challengeToken, otp } })
}

/** Gui lai OTP dang nhap buoc 2 - backend tu bo qua neu chua het cooldown 60s. */
export function resendLoginOtp(challengeToken: string) {
  return apiFetch<TwoFactorChallengeResponse>('/auth/login/two-factor/resend', { method: 'POST', body: { challengeToken } })
}

/** Khop SecuritySettingsResponse.java - trang thai bao mat cua chinh minh. */
export interface SecuritySettingsResponse {
  email: string
  phone: string | null
  phoneVerified: boolean
  hasPassword: boolean
  googleLinked: boolean
  twoFactorEnabled: boolean
  loginAlertEnabled: boolean
  createdAt: string
}

export function getSecuritySettings() {
  return apiFetch<SecuritySettingsResponse>('/auth/me/security')
}

/** Bat/tat xac thuc hai lop qua email - bat buoc mat khau hien tai. */
export function updateTwoFactor(enabled: boolean, currentPassword: string) {
  return apiFetch<SecuritySettingsResponse>('/auth/me/two-factor', { method: 'PATCH', body: { enabled, currentPassword } })
}

/** Bat/tat email canh bao khi dang nhap tu thiet bi la - khong can mat khau. */
export function updateLoginAlert(enabled: boolean) {
  return apiFetch<SecuritySettingsResponse>('/auth/me/login-alert', { method: 'PATCH', body: { enabled } })
}

/** Khop AuthSessionResponse.java - 1 thiet bi dang dang nhap. */
export interface AuthSessionResponse {
  sessionId: string
  app: 'client' | 'admin' | 'mobile' | null
  deviceLabel: string
  deviceType: 'DESKTOP' | 'MOBILE' | 'UNKNOWN'
  ipAddress: string | null
  startedAt: string
  lastActiveAt: string
  current: boolean
}

export function listSessions() {
  return apiFetch<AuthSessionResponse[]>('/auth/sessions')
}

/** Dang xuat 1 thiet bi khac (khong dung cho chinh thiet bi nay - dung logout()). */
export function revokeSession(sessionId: string) {
  return apiFetch<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' })
}

/** Dang xuat moi thiet bi khac, tra ve so thiet bi vua dang xuat. */
export function revokeOtherSessions() {
  return apiFetch<number>('/auth/sessions/revoke-others', { method: 'POST' })
}

/** Dang nhap hoac dang ky bang Google (ID token tu @react-oauth/google). Neu email trung mot
 *  tai khoan mat khau da co san va chua tung gan Google, backend tra loi
 *  AUTH-409-GOOGLE_LINK_CONFIRMATION_REQUIRED - goi confirmGoogleLink() sau khi nguoi dung xac
 *  nhan, khong tu goi lai loginWithGoogle(). */
export function loginWithGoogle(idToken: string) {
  return apiFetch<TokenResponse>('/auth/google', { method: 'POST', body: { idToken } })
}

/** Xac nhan gan tai khoan Google vao tai khoan mat khau da co san, chi goi sau khi nguoi dung
 *  dong y o man hoi lai (xem GoogleAuthButton.tsx). */
export function confirmGoogleLink(idToken: string) {
  return apiFetch<TokenResponse>('/auth/google/confirm-link', { method: 'POST', body: { idToken } })
}

/** Doc rieng claim "email" tu phan payload cua ID token JWT, chi de hien thi o man hoi lai
 *  lien ket Google - khong verify chu ky (backend da lam viec do), khong dung ket qua nay cho
 *  bat ky quyet dinh nghiep vu nao. Tra null neu token khong dung dinh dang JWT. */
export function decodeGoogleEmail(idToken: string): string | null {
  try {
    const payloadSegment = idToken.split('.')[1]
    const normalized = payloadSegment.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(normalized)) as { email?: string }
    return payload.email ?? null
  } catch {
    return null
  }
}

/** Xoay vong phien bang refresh token trong cookie httpOnly - khong can body. */
export function refresh() {
  return apiFetch<TokenResponse>('/auth/refresh', { method: 'POST' })
}

export function logout() {
  return apiFetch<void>('/auth/logout', { method: 'POST' })
}

export function verifyEmail(payload: { email: string, otp: string }) {
  return apiFetch<void>('/auth/verify-email', { method: 'POST', body: payload })
}

export function resendVerification(payload: { email: string }) {
  return apiFetch<{ retryAfterSeconds: number }>('/auth/resend-verification', { method: 'POST', body: payload })
}

export function forgotPassword(payload: { email: string }) {
  return apiFetch<{ retryAfterSeconds: number }>('/auth/forgot-password', { method: 'POST', body: payload })
}

export function resetPassword(payload: { email: string, otp: string, newPassword: string, confirmNewPassword: string }) {
  return apiFetch<void>('/auth/reset-password', { method: 'POST', body: payload })
}

/** Doi mat khau khi da dang nhap (can access token) - khac resetPassword, khong dung OTP. Thanh cong se thu hoi phien hien tai (refresh token cookie), FE phai tu logout/dieu huong ve dang nhap. */
export function changePassword(payload: { currentPassword: string, newPassword: string, confirmNewPassword: string }) {
  return apiFetch<void>('/auth/change-password', { method: 'POST', body: payload })
}

/** Doi/them so dien thoai khi da dang nhap - phai kem newFirebaseIdToken vua xac minh xong
 *  cho so MOI qua Firebase Phone Auth (xem features/auth/PhoneVerificationFlow.tsx), backend
 *  xac minh lai token nay va doi chieu claim phone_number truoc khi luu. Khi DOI so (tai khoan
 *  da co so cu duoc xac minh), phai kem them oldFirebaseIdToken vua xac minh xong cho so CU -
 *  xem PhoneChangeDialog.tsx; bo trong khi day la lan dau them so (khong co gi de chung minh
 *  quyen so huu so cu). Loi AUTH-409-PHONE_EXISTS neu so nay da duoc tai khoan khac dung,
 *  AUTH-400-PHONE_VERIFICATION_MISMATCH neu token so moi xac minh cho mot so khac,
 *  AUTH-409-OLD_PHONE_NOT_VERIFIED neu thieu/sai oldFirebaseIdToken luc doi so. Khac
 *  changePassword: khong thu hoi phien. */
export function updatePhone(phone: string, newFirebaseIdToken: string, oldFirebaseIdToken?: string) {
  return apiFetch<void>('/auth/me/phone', { method: 'PATCH', body: { phone, newFirebaseIdToken, oldFirebaseIdToken } })
}

/** Kiem tra so dien thoai da duoc tai khoan khac dung chua - goi TRUOC khi gui OTP Firebase
 *  o buoc nhap so (xem PhoneVerificationFlow.tsx), de bao loi ngay thay vi doi den buoc xac
 *  minh OTP moi biet. Loi AUTH-409-PHONE_EXISTS neu so nay da duoc dang ky. */
export function checkPhoneAvailable(phone: string) {
  return apiFetch<void>('/auth/me/phone/check', { method: 'POST', body: { phone } })
}

// ---------------------------------------------------------------------------
// Doi email - luong 4 buoc: gui OTP toi email hien tai -> xac minh -> nhap email moi
// (gui OTP rieng toi email do) -> xac minh -> doi that su. Xem EmailChangeDialog.tsx.
// ---------------------------------------------------------------------------

/** Buoc 1: gui OTP toi email hien tai cua chinh minh. */
export function requestEmailChange() {
  return apiFetch<void>('/auth/me/email-change/request', { method: 'POST' })
}

/** Buoc 2: xac minh OTP da gui toi email hien tai. */
export function verifyOldEmailForChange(otp: string) {
  return apiFetch<void>('/auth/me/email-change/verify-old', { method: 'POST', body: { otp } })
}

/** Buoc 3: nhap email moi, gui OTP rieng toi dia chi do - loi AUTH-409-EMAIL_EXISTS neu da co ai dung email nay. */
export function requestNewEmailForChange(newEmail: string) {
  return apiFetch<void>('/auth/me/email-change/new-email', { method: 'POST', body: { newEmail } })
}

/** Buoc 4 (cuoi): xac minh OTP email moi - thanh cong thi doi email that su, khong thu hoi phien. */
export function confirmEmailChange(otp: string) {
  return apiFetch<void>('/auth/me/email-change/confirm', { method: 'POST', body: { otp } })
}

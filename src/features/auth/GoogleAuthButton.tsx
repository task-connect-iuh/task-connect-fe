import { useEffect, useRef, useState } from 'react'
import { GoogleLogin } from '@react-oauth/google'
import type { CredentialResponse } from '@react-oauth/google'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { confirmGoogleLink, decodeGoogleEmail, loginWithGoogle } from '../../api/auth.ts'
import type { TokenResponse } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'

// Kich thuoc goc cua nut Google chinh thuc: chieu rong toi da @react-oauth/google cho phep qua
// prop "width" (gioi han cung cua Google) va chieu cao xap xi cua size="large" - dung lam mau
// de keo gian (scale CSS, KHAC nhau theo 2 chieu) cho phu kin nut tu ve, xem GoogleLoginButton.
const GOOGLE_BUTTON_BASE_WIDTH = 400
const GOOGLE_BUTTON_BASE_HEIGHT = 40

const GOOGLE_LABELS = {
  signin_with: 'Đăng nhập với Google',
  signup_with: 'Đăng ký với Google',
  continue_with: 'Tiếp tục với Google',
} as const

/** Logo "G" 4 mau chinh thuc cua Google (tuong duong assets/images/google-logo.png o mobile). */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

/**
 * Nut Google bo goc + vien xanh giong mobile (GoogleAuthButton.tsx o task-connect-mobile). Google
 * ve nut chinh thuc qua renderButton() nen khong style duoc bo goc/vien/chu - nen o day VE NUT
 * RIENG (logo + chu tieng Viet tuy y, class tc-google-btn trong index.css) roi CHONG nut Google
 * chinh thuc len tren, trong suot (opacity gan 0) va keo gian phu kin nut tu ve: nguoi dung nhin
 * thay nut tu ve nhung moi cu bam thuc ra trung iframe Google that.
 *
 * Giu nut chinh thuc (KHONG thay bang google.accounts.id.prompt() goi tu click - da thu va bo,
 * lan gan nhat 2026-09-05): prompt() (One Tap) chi dang nhap ngam duoc cho nguoi DA SAN phien
 * Google trong trinh duyet. Voi nguoi chua dang nhap Google san (trinh duyet moi, che do an
 * danh...), Google tra ve "Provider's accounts list is empty" va prompt() luon skip - hong han
 * voi phan lon nguoi dung. Nut GoogleLogin chinh thuc mo cua so dang nhap Google day du nen
 * dung cho MOI nguoi dung.
 */
function GoogleLoginButton(props: { onSuccess: (c: CredentialResponse) => void, onError: () => void, text: 'signin_with' | 'signup_with' | 'continue_with' }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState({ x: 1, y: 1 })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect || !rect.width || !rect.height) return
      setScale({ x: rect.width / GOOGLE_BUTTON_BASE_WIDTH, y: rect.height / GOOGLE_BUTTON_BASE_HEIGHT })
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={containerRef} className="tc-google-btn">
      <GoogleLogo />
      <span>{GOOGLE_LABELS[props.text]}</span>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', opacity: 0.001 }}>
        <div style={{ width: GOOGLE_BUTTON_BASE_WIDTH, height: GOOGLE_BUTTON_BASE_HEIGHT, transform: `scale(${scale.x}, ${scale.y})`, transformOrigin: 'top left' }}>
          <GoogleLogin
            onSuccess={props.onSuccess}
            onError={props.onError}
            size="large"
            width={GOOGLE_BUTTON_BASE_WIDTH}
            text={props.text}
            shape="rectangular"
          />
        </div>
      </div>
    </div>
  )
}

interface GoogleAuthButtonProps {
  /** Dang nhap Google thanh cong (truc tiep hoac sau khi xac nhan lien ket) - trang cha tu
   *  set session va dieu huong, giong het nhanh thanh cong cua dang nhap bang mat khau. */
  onSuccess: (tokens: TokenResponse) => void
  /** Loi khong phai "can xac nhan lien ket" (token khong hop le, tai khoan bi khoa/dinh chi...)
   *  - trang cha tu quyet dinh hien thi the nao, giong het cach xu ly loi dang nhap mat khau. */
  onError: (error: unknown) => void
  /** Nhan nut Google: "continue_with" (Dang nhap, mac dinh) hoac "signup_with" (Dang ky) -
   *  Google tu dich/hien theo ngon ngu cua GoogleOAuthProvider (locale="vi" o main.tsx). Chi 4
   *  gia tri co dinh Google cho phep, khong custom duoc chuoi tuy y - xem PROGRESS-FE.md muc 74. */
  text?: 'signin_with' | 'signup_with' | 'continue_with'
}

/**
 * Nut "Tiep tuc voi Google" dung chung cho LoginPage va RegisterPage, tu quan ly ca buoc xac
 * nhan lien ket tai khoan khi email trung mot tai khoan mat khau da co san (xem
 * AuthService.loginWithGoogle() o backend - khong tu lien ket ngam dinh nua).
 *
 * Hai che do hien thi:
 * - "idle" (mac dinh): divider "hoac" (bam sat token mau/spacing cua AuthScreens.dc.html) roi
 *   toi nut Google bo goc + vien xanh (GoogleLoginButton) - hinh tu ve, bam vao van la nut
 *   that cua Google nam trong suot ben tren.
 * - "confirm": panel hoi lai kieu GitHub ("Add new sign in method"), chi hien email (decode
 *   ngay tu ID token vua nhan, khong qua backend) - KHONG bao gio hien bat ky thong tin gi ve
 *   mat khau (bcrypt la hash mot chieu, khong the suy nguoc, va he lo du mot phan mat khau
 *   that van la anti-pattern bao mat).
 */
export function GoogleAuthButton({ onSuccess, onError, text = 'continue_with' }: GoogleAuthButtonProps) {
  const [pendingIdToken, setPendingIdToken] = useState<string | null>(null)
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleCredential = async (credentialResponse: CredentialResponse) => {
    const idToken = credentialResponse.credential
    if (!idToken) return

    setBusy(true)
    try {
      const tokens = await loginWithGoogle(idToken)
      onSuccess(tokens)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'AUTH-409-GOOGLE_LINK_CONFIRMATION_REQUIRED') {
        // Khong tu goi lai lan nua - cho nguoi dung bam "Lien ket tai khoan" o panel confirm.
        setPendingIdToken(idToken)
        setPendingEmail(decodeGoogleEmail(idToken))
      } else {
        onError(error)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmLink = async () => {
    if (!pendingIdToken) return
    setBusy(true)
    try {
      const tokens = await confirmGoogleLink(pendingIdToken)
      onSuccess(tokens)
    } catch (error) {
      onError(error)
    } finally {
      setBusy(false)
      setPendingIdToken(null)
      setPendingEmail(null)
    }
  }

  const cancelLink = () => {
    setPendingIdToken(null)
    setPendingEmail(null)
  }

  if (pendingIdToken) {
    return (
      <Alert tone="info" title="Email này đã có tài khoản">
        <div className="flex flex-col gap-3">
          <p className="m-0">
            {pendingEmail ? <strong>{pendingEmail}</strong> : 'Email Google này'} đã có tài khoản trên
            TaskConnect. Bạn có muốn bật đăng nhập bằng Google cho tài khoản này không?
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="md" block disabled={busy} onClick={handleConfirmLink}>
              {busy ? 'Đang liên kết…' : 'Liên kết tài khoản'}
            </Button>
            <button
              className="tc-link-btn"
              type="button"
              onClick={cancelLink}
              disabled={busy}
              style={{ alignSelf: 'center', background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}
            >
              Hủy bỏ
            </button>
          </div>
        </div>
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)', color: 'var(--text-faint)', fontSize: 'var(--fs-sm)' }}>
        <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        hoặc
        <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
      </div>
      <GoogleLoginButton
        onSuccess={handleCredential}
        onError={() => onError(new Error('Không kết nối được với Google. Vui lòng thử lại.'))}
        text={text}
      />
    </div>
  )
}

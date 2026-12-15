import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { AuthLayout } from '../../../features/auth/AuthLayout.tsx'
import { GoogleAuthButton } from '../../../features/auth/GoogleAuthButton.tsx'
import { PasswordInput } from '../../../features/auth/PasswordInput.tsx'
import { isTwoFactorChallenge, login, resendVerification } from '../../../api/auth.ts'
import type { TokenResponse, TwoFactorChallengeResponse } from '../../../api/auth.ts'
import { ApiError } from '../../../api/client.ts'
import { finishLoginAndRedirect } from '../../../features/auth/postLoginRedirect.ts'
import { submitOnEnter } from '../../../features/auth/submitOnEnter.ts'
import { TwoFactorLoginStep } from '../../../features/auth/TwoFactorLoginStep.tsx'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
// So dien thoai dang dia phuong Viet Nam (0xxxxxxxxx) - khop dung PHONE_PATTERN cua
// PhoneVerificationFlow.tsx, backend chi chap nhan dang nay khi tim theo phone (xem
// AuthService.looksLikePhone()).
const PHONE_PATTERN = /^0\d{9}$/

/**
 * Tu lan sai mat khau lien tiep thu 3 (o form nay, khong phai so lieu that tu backend -
 * xem ghi chu tai handleSubmit) canh bao truoc khi tai khoan bi khoa. KHONG doc so nay tu
 * backend: backend chi tra cung mot AUTH-401-INVALID_CREDENTIALS bat ke email co ton tai
 * hay khong, de khong lo cho ke tan cong biet email nao da dang ky (xem PROGRESS.md).
 */
const FAILED_ATTEMPT_WARNING_THRESHOLD = 3

/** UC02 - dang nhap bang email HOAC so dien thoai + mat khau, dieu huong theo vai tro sau khi thanh cong. */
export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [locked, setLocked] = useState(false)
  const [formError, setFormError] = useState('')
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [busy, setBusy] = useState(false)
  // Tai khoan bat xac thuc hai lop (V109): dung mat khau xong backend tra thu thach thay vi token.
  const [challenge, setChallenge] = useState<TwoFactorChallengeResponse | null>(null)
  const justReset = Boolean((location.state as { justReset?: boolean } | null)?.justReset)
  const justVerified = Boolean((location.state as { justVerified?: boolean } | null)?.justVerified)
  const sessionExpired = Boolean((location.state as { expired?: boolean } | null)?.expired)

  const validate = () => {
    let ok = true
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setEmailError('Nhập email hoặc số điện thoại của bạn.')
      ok = false
    } else if (!EMAIL_PATTERN.test(trimmedEmail) && !PHONE_PATTERN.test(trimmedEmail)) {
      setEmailError('Email hoặc số điện thoại chưa đúng định dạng.')
      ok = false
    } else {
      setEmailError('')
    }
    if (!password) {
      setPasswordError('Nhập mật khẩu.')
      ok = false
    } else {
      setPasswordError('')
    }
    return ok
  }

  // Dung chung cho dang nhap bang mat khau va dang nhap bang Google - ca 2 cung tra ve
  // TokenResponse va di den cung mot noi sau khi thanh cong (finishLoginAndRedirect tu set
  // session TRUOC roi moi navigate - /tong-quan boc RoleGuard, doi hoi session da co san).
  const finishLogin = (tokens: TokenResponse) => {
    const from = (location.state as { from?: string } | null)?.from
    finishLoginAndRedirect(tokens, navigate, { from })
  }

  // Loi dang nhap Google khong phai "can xac nhan lien ket" (GoogleAuthButton da tu xu ly
  // nhanh do) - anh xa cung 2 nhanh nhu loi dang nhap mat khau: AUTH-423-ACCOUNT_LOCKED rieng,
  // con lai hien chung trong formError. Tai khoan Google luon ACTIVE ngay khi co token thanh
  // cong nen khong co nhanh EMAIL_NOT_VERIFIED o day.
  const handleGoogleError = (error: unknown) => {
    setFormError('')
    setLocked(false)
    if (error instanceof ApiError && error.code === 'AUTH-423-ACCOUNT_LOCKED') {
      setLocked(true)
    } else if (error instanceof ApiError) {
      setFormError(error.message)
    } else {
      setFormError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
    }
  }

  const handleSubmit = async () => {
    setFormError('')
    setLocked(false)
    if (!validate()) return

    setBusy(true)
    try {
      const result = await login({ email: email.trim(), password })
      if (isTwoFactorChallenge(result)) {
        setChallenge(result)
        return
      }
      const tokens = result
      finishLogin(tokens)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'AUTH-423-ACCOUNT_LOCKED') {
        setLocked(true)
      } else if (error instanceof ApiError && error.code === 'AUTH-403-EMAIL_NOT_VERIFIED') {
        // login() gio tu choi thang tai khoan UNVERIFIED (khong con cap token) - tu gui lai
        // OTP roi dua sang /xac-minh. Khong con session nao de set o day ca. Loi nay chi xay
        // ra khi dinh danh go vao la email: tai khoan UNVERIFIED chua tung co phone duoc xac
        // minh (phone chi duoc ghi sau khi tai khoan da ACTIVE, xem AuthService.updatePhone()),
        // nen khong bao gio khop qua nhanh tim-theo-phone.
        try {
          await resendVerification({ email: email.trim() })
        } catch {
          // Bo qua loi gui lai o day - man xac minh van co nut "Gui lai ma" neu can dung lai.
        }
        navigate('/xac-minh', {
          state: {
            mode: 'signup',
            email: email.trim(),
            entryNotice: 'Tài khoản của bạn chưa xác thực email. Chúng tôi vừa gửi mã xác minh mới đến email này.',
            backPath: '/dang-nhap',
            backState: { email: email.trim() },
          },
        })
      } else if (error instanceof ApiError) {
        setFormError(error.message)
        // Dem so lan sai lien tiep NGAY TAI FORM NAY de canh bao truoc khi khoa - khong
        // suy ra tu noi dung phan hoi backend (message luon giong nhau du email co ton tai
        // hay khong, tranh lo thong tin tai khoan - xem ghi chu tren FAILED_ATTEMPT_WARNING_THRESHOLD).
        if (error.code === 'AUTH-401-INVALID_CREDENTIALS') {
          setFailedAttempts((count) => count + 1)
        }
      } else {
        setFormError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setBusy(false)
    }
  }

  if (challenge) {
    return (
      <AuthLayout variant="login" homeLink>
        <TwoFactorLoginStep
          challenge={challenge}
          onSuccess={finishLogin}
          onRestart={(message) => {
            setChallenge(null)
            setPassword('')
            setFormError(message ?? '')
          }}
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout variant="login" homeLink>
      <div className="flex flex-col gap-6" onKeyDown={submitOnEnter(handleSubmit, busy || locked)}>
        <div className="flex flex-col gap-2">
          <h2 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', fontWeight: 'var(--fw-black)', color: 'var(--text-title)' }}>
            Đăng nhập
          </h2>
          <p className="m-0" style={{ color: 'var(--text-muted)' }}>
            Chưa có tài khoản? <Link to="/dang-ky" style={{ color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}>Đăng ký</Link>
          </p>
        </div>

        {justReset && !locked && !formError && (
          <Alert tone="success" title="Đặt lại mật khẩu thành công">Đăng nhập lại bằng mật khẩu mới của bạn.</Alert>
        )}

        {justVerified && !locked && !formError && (
          <Alert tone="success" title="Xác thực email thành công">Đăng nhập để bắt đầu sử dụng TaskConnect.</Alert>
        )}

        {sessionExpired && !locked && !formError && (
          <Alert tone="warning" title="Phiên đăng nhập đã hết hạn">Đăng nhập lại để tiếp tục.</Alert>
        )}

        {locked && (
          <Alert tone="danger" icon="octagon-alert" title="Tài khoản tạm khoá 15 phút">
            Bạn đã nhập sai mật khẩu quá nhiều lần. Việc đang chạy và tiền đang lưu trên hệ thống không bị ảnh hưởng. Để vào lại ngay, hãy đặt lại mật khẩu bằng mã gửi qua email.
          </Alert>
        )}

        {formError && !locked && (
          <Alert tone="danger" title="Không đăng nhập được">{formError}</Alert>
        )}

        {formError && !locked && failedAttempts >= FAILED_ATTEMPT_WARNING_THRESHOLD && (
          <Alert tone="warning" title="Bạn đã nhập sai nhiều lần liên tiếp">
            Nếu tiếp tục sai, tài khoản sẽ bị tạm khoá 15 phút sau lần sai thứ 5. Kiểm tra lại mật khẩu hoặc dùng &quot;Quên mật khẩu?&quot; bên dưới.
          </Alert>
        )}

        <div className="flex flex-col gap-4">
          <Field label="Email/Số điện thoại" error={emailError}>
            <Input
              icon="user"
              type="text"
              placeholder="mai.nguyen@email.com hoặc 0912345678"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setFailedAttempts(0)
              }}
              error={!!emailError}
              disabled={locked || busy}
            />
          </Field>

          <PasswordInput
            label="Mật khẩu"
            placeholder="Nhập mật khẩu"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={passwordError}
            disabled={locked || busy}
            show={showPassword}
            onToggleShow={() => setShowPassword((value) => !value)}
          />

          <Link to="/quen-mat-khau" style={{ alignSelf: 'flex-end', fontSize: 'var(--fs-sm)', color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}>
            Quên mật khẩu?
          </Link>

          <Button variant="primary" size="lg" block disabled={busy || locked} onClick={handleSubmit}>
            {busy ? 'Đang kiểm tra…' : 'Đăng nhập'}
          </Button>

          <GoogleAuthButton onSuccess={finishLogin} onError={handleGoogleError} text="signin_with" />
        </div>

        <p className="m-0" style={{ fontSize: 'var(--fs-xs)', lineHeight: 1.6, color: 'var(--text-muted)' }}>
          Khi đăng nhập, bạn đồng ý với{' '}
          <Link to="/dieu-khoan" target="_blank" style={{ color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}>Điều khoản sử dụng</Link>{' '}
          và{' '}
          <Link to="/chinh-sach-quyen-rieng-tu" target="_blank" style={{ color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}>Chính sách quyền riêng tư</Link>.
        </p>
      </div>
    </AuthLayout>
  )
}

import { useEffect, useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { resendLoginOtp, verifyLoginOtp } from '../../api/auth.ts'
import type { TokenResponse, TwoFactorChallengeResponse } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'
import { submitOnEnter } from './submitOnEnter.ts'

// Thu thach da het hieu luc hoan toan (het han / sai qua 5 lan) - phai quay lai nhap mat khau.
const RESTART_CODES = new Set(['AUTH-401-INVALID_LOGIN_CHALLENGE', 'AUTH-429-TOO_MANY_LOGIN_OTP_ATTEMPTS'])

interface TwoFactorLoginStepProps {
  challenge: TwoFactorChallengeResponse
  onSuccess: (tokens: TokenResponse) => void
  /** Quay lai form mat khau (nguoi dung bam "Quay lai" hoac thu thach het han). */
  onRestart: (message?: string) => void
}

/**
 * Buoc 2 dang nhap khi tai khoan bat xac thuc hai lop qua email (V109): nhap ma 6 so vua gui toi email da che,
 * gui lai sau 60s. Thanh cong thi tra TokenResponse ve LoginPage de di tiep luong sau dang nhap nhu binh thuong.
 */
export function TwoFactorLoginStep({ challenge, onSuccess, onRestart }: TwoFactorLoginStepProps) {
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(challenge.resendCooldownSeconds)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  /** Gui OTP len backend, ma het hieu luc thi dua ve form mat khau kem ly do. */
  const handleVerify = async () => {
    if (!/^\d{6}$/.test(otp)) {
      setError('Mã xác minh gồm 6 chữ số.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const tokens = await verifyLoginOtp(challenge.challengeToken, otp)
      onSuccess(tokens)
    } catch (err) {
      if (err instanceof ApiError && err.code && RESTART_CODES.has(err.code)) {
        onRestart(err.message)
      } else {
        setError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setBusy(false)
    }
  }

  /** Gui lai ma - backend bo qua neu chua het 60s, nen FE cung khoa nut dung 60s. */
  const handleResend = async () => {
    setError('')
    setBusy(true)
    try {
      const next = await resendLoginOtp(challenge.challengeToken)
      setCooldown(next.resendCooldownSeconds)
      setNotice(`Đã gửi mã mới tới ${next.maskedEmail}.`)
    } catch (err) {
      if (err instanceof ApiError && err.code && RESTART_CODES.has(err.code)) {
        onRestart(err.message)
      } else {
        setError(err instanceof ApiError ? err.message : 'Không gửi lại được mã. Thử lại sau.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6" onKeyDown={submitOnEnter(handleVerify, busy)}>
      <div className="flex flex-col gap-2">
        <h2 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', fontWeight: 'var(--fw-black)', color: 'var(--text-title)' }}>
          Xác thực hai lớp
        </h2>
        <p className="m-0" style={{ color: 'var(--text-muted)' }}>
          Chúng tôi vừa gửi mã 6 số tới <strong style={{ color: 'var(--text-body)' }}>{challenge.maskedEmail}</strong>. Mã có hiệu lực {Math.round(challenge.expiresInSeconds / 60)} phút.
        </p>
      </div>

      {notice && !error && <Alert tone="success" title="Đã gửi lại mã">{notice}</Alert>}
      {error && <Alert tone="danger" title="Chưa xác minh được">{error}</Alert>}

      <div className="flex flex-col gap-4">
        <Field label="Mã xác minh" hint="Không thấy email? Kiểm tra thư mục Spam/Quảng cáo.">
          <Input
            icon="shield-check"
            numeric
            inputMode="numeric"
            autoFocus
            maxLength={6}
            placeholder="• • • • • •"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            disabled={busy}
            error={!!error}
          />
        </Field>

        <Button variant="primary" size="lg" block disabled={busy || otp.length !== 6} onClick={() => void handleVerify()}>
          {busy ? 'Đang kiểm tra…' : 'Xác nhận và đăng nhập'}
        </Button>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Button variant="ghost" size="sm" icon="arrow-left" disabled={busy} onClick={() => onRestart()}>
            Quay lại
          </Button>
          <Button variant="ghost" size="sm" icon="refresh-cw" disabled={busy || cooldown > 0} onClick={() => void handleResend()}>
            {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã'}
          </Button>
        </div>
      </div>
    </div>
  )
}

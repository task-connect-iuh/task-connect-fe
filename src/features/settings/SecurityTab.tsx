import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Icon } from '@ds/components/core/Icon'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { Switch } from '@ds/components/forms/Switch'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { EmailChangeDialog } from '../../components/EmailChangeDialog.tsx'
import { PasswordInput } from '../auth/PasswordInput.tsx'
import { changePassword, forgotPassword, listSessions, revokeOtherSessions, revokeSession, updateLoginAlert, updateTwoFactor } from '../../api/auth.ts'
import type { AuthSessionResponse, SecuritySettingsResponse } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import { useToastStore } from '../../stores/useToastStore.ts'
import { formatDate, formatShortDateTime } from '../../utils/formatDate.ts'
import { useLockBodyScroll } from '../../utils/useLockBodyScroll.ts'

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/

const APP_LABEL: Record<string, string> = { client: 'Web', mobile: 'Ứng dụng di động', admin: 'Trang quản trị' }

/** "vừa xong" / "12 phút trước" / "3 giờ trước" / ngày cụ thể - dùng cho cột hoạt động gần nhất. */
function relativeTime(iso: string): string {
  const diffMinutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (diffMinutes < 2) return 'vừa xong'
  if (diffMinutes < 60) return `${diffMinutes} phút trước`
  const hours = Math.round(diffMinutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} ngày trước`
  return formatDate(iso)
}

interface SecurityTabProps {
  security: SecuritySettingsResponse | null
  loadError: string
  onSecurityChange: (next: SecuritySettingsResponse) => void
}

/**
 * Cai dat -> Tai khoan & bao mat (2026-11-09, thay AccountSecurityPage.tsx /ho-so/bao-mat): email dang nhap, mat khau,
 * xac thuc hai lop qua email (V109) va "Thiet bi dang dang nhap" (liet ke + dang xuat tu xa). Moi thao tac doi thong
 * tin dang nhap deu xac thuc lai (OTP email hoac mat khau hien tai) - khong co "che do sua" thuong truc.
 */
export function SecurityTab({ security, loadError, onSecurityChange }: SecurityTabProps) {
  const navigate = useNavigate()

  const [showEmailDialog, setShowEmailDialog] = useState(false)
  // Doi mat khau xong: hien dialog bao da bi dang xuat khoi moi thiet bi, bam xac nhan moi ve trang dang nhap.
  const [passwordChangedNotice, setPasswordChangedNotice] = useState(false)

  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordErrors, setPasswordErrors] = useState<{ currentPassword?: string, newPassword?: string, confirm?: string }>({})
  const [passwordFormError, setPasswordFormError] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)

  const [resetBusy, setResetBusy] = useState(false)
  const [loginAlertBusy, setLoginAlertBusy] = useState(false)

  // Gia tri muon chuyen sang khi bam cong tac 2 lop - mo dialog hoi mat khau, null = dong dialog.
  const [twoFactorTarget, setTwoFactorTarget] = useState<boolean | null>(null)

  const [sessions, setSessions] = useState<AuthSessionResponse[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [sessionsError, setSessionsError] = useState('')
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null)

  const loadSessions = useCallback(() => {
    setSessionsLoading(true)
    setSessionsError('')
    listSessions()
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204; sessions duoc doc thang
      // (sessions.filter/.map/.length) khong co "?." nen se crash ngay neu khong guard (2026-12-01).
      .then((list) => setSessions(list ?? []))
      .catch((error) => setSessionsError(error instanceof ApiError ? error.message : 'Không tải được danh sách thiết bị.'))
      .finally(() => setSessionsLoading(false))
  }, [])

  useEffect(() => { loadSessions() }, [loadSessions])

  const resetPasswordForm = () => {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
    setPasswordErrors({})
    setPasswordFormError('')
    setShowPassword(false)
  }

  /** Doi mat khau - backend thu hoi moi phien (ke ca phien nay) nen dang xuat va ve trang dang nhap. */
  const handleChangePassword = async () => {
    const nextErrors: typeof passwordErrors = {}
    if (!currentPassword) nextErrors.currentPassword = 'Nhập mật khẩu hiện tại.'
    if (!newPassword) nextErrors.newPassword = 'Nhập mật khẩu mới.'
    else if (!PASSWORD_PATTERN.test(newPassword)) nextErrors.newPassword = 'Cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số.'
    if (!confirmNewPassword) nextErrors.confirm = 'Nhập lại mật khẩu mới.'
    else if (confirmNewPassword !== newPassword) nextErrors.confirm = 'Hai mật khẩu chưa khớp nhau.'
    setPasswordErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setPasswordFormError('')
    setPasswordBusy(true)
    try {
      await changePassword({ currentPassword, newPassword, confirmNewPassword })
      // Chua logout() o day: store ve null se de RoleGuard day di ngay, dialog khong kip hien. Logout khi bam xac nhan.
      setPasswordChangedNotice(true)
    } catch (error) {
      setPasswordFormError(error instanceof ApiError ? error.message : 'Không đổi được mật khẩu. Kiểm tra mạng rồi thử lại.')
    } finally {
      setPasswordBusy(false)
    }
  }

  /**
   * Tai khoan Google chua co mat khau: gui ma dat lai toi email dang nhap roi vao luong /xac-minh -> /dat-lai-mat-khau
   * (cung luong "Quen mat khau" o trang dang nhap, nhung khong can go lai email vi da biet san).
   */
  const handleForgotPassword = async () => {
    if (!security) return
    setResetBusy(true)
    try {
      await forgotPassword({ email: security.email })
      navigate('/xac-minh', {
        state: { mode: 'reset', email: security.email, backPath: '/cai-dat/bao-mat' },
      })
    } catch (error) {
      useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không gửi được mã. Kiểm tra mạng rồi thử lại.')
    } finally {
      setResetBusy(false)
    }
  }

  /** Bat/tat email canh bao dang nhap la - luu ngay, khong can xac nhan mat khau (xem AuthService.updateLoginAlert). */
  const handleToggleLoginAlert = async (enabled: boolean) => {
    setLoginAlertBusy(true)
    try {
      const next = await updateLoginAlert(enabled)
      onSecurityChange(next)
      useToastStore.getState().pushToast('success', next.loginAlertEnabled ? 'Đã bật email cảnh báo đăng nhập lạ.' : 'Đã tắt email cảnh báo đăng nhập lạ.')
    } catch (error) {
      useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setLoginAlertBusy(false)
    }
  }

  /** Dang xuat 1 thiet bi khac. */
  const handleRevoke = async (session: AuthSessionResponse) => {
    setSessionBusyId(session.sessionId)
    try {
      await revokeSession(session.sessionId)
      setSessions((prev) => prev.filter((item) => item.sessionId !== session.sessionId))
      useToastStore.getState().pushToast('success', `Đã đăng xuất ${session.deviceLabel}.`)
    } catch (error) {
      useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không đăng xuất được thiết bị.')
      loadSessions()
    } finally {
      setSessionBusyId(null)
    }
  }

  /** Dang xuat moi thiet bi khac, giu thiet bi nay. */
  const handleRevokeOthers = async () => {
    setSessionBusyId('others')
    try {
      const count = await revokeOtherSessions()
      setSessions((prev) => prev.filter((item) => item.current))
      useToastStore.getState().pushToast('success', count > 0 ? `Đã đăng xuất ${count} thiết bị khác.` : 'Không có thiết bị nào khác đang đăng nhập.')
    } catch (error) {
      useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không đăng xuất được các thiết bị khác.')
    } finally {
      setSessionBusyId(null)
    }
  }

  const otherSessions = sessions.filter((item) => !item.current)
  const hasPassword = security?.hasPassword ?? true

  // Muc bao mat - chi dua tren du lieu that tu /auth/me/security.
  const checklist = security
    ? [
        { ok: true, label: 'Email đã xác minh', hint: security.email },
        { ok: security.phoneVerified, label: 'Số điện thoại đã xác minh', hint: security.phone ?? 'Chưa có số' },
        { ok: security.hasPassword || security.googleLinked, label: security.hasPassword ? 'Đã đặt mật khẩu' : 'Đăng nhập bằng Google', hint: security.googleLinked ? 'Đã liên kết Google' : 'Chưa liên kết Google' },
        { ok: security.twoFactorEnabled || !security.hasPassword, label: 'Xác thực hai lớp qua email', hint: !security.hasPassword ? 'Không cần — chỉ đăng nhập bằng Google' : security.twoFactorEnabled ? 'Đang bật' : 'Đang tắt — nên bật' },
      ]
    : []
  const score = checklist.filter((item) => item.ok).length

  return (
    <div className="tc-cols-rail" style={{ '--tc-rail': '360px', gap: 'var(--sp-6)', alignItems: 'start' } as CSSProperties}>
      <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
        {loadError && <Alert tone="danger" title="Không tải được thông tin bảo mật">{loadError}</Alert>}

        <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
          <h3>Thông tin đăng nhập</h3>

          <Field label="Email đăng nhập" hint="Nhận biên nhận thanh toán, mã đăng nhập và thông báo bảo mật.">
            <div className="flex gap-3 items-center flex-wrap">
              <Input icon="mail" style={{ flex: '1 1 220px' }} value={security?.email ?? ''} readOnly disabled />
              <Button variant="secondary" icon="shield-check" disabled={!security} onClick={() => setShowEmailDialog(true)}>Đổi email</Button>
            </div>
          </Field>

          {!showPasswordForm
            ? (
                <Field label="Mật khẩu" hint={hasPassword ? 'Đổi xong bạn sẽ cần đăng nhập lại trên mọi thiết bị.' : 'Tài khoản tạo bằng Google chưa có mật khẩu — bấm "Quên mật khẩu" để nhận mã qua email và đặt mật khẩu. Đặt xong bạn sẽ phải đăng nhập lại trên mọi thiết bị.'}>
                  <div className="flex gap-3 items-center flex-wrap">
                    <Input icon="lock" style={{ flex: '1 1 220px' }} type="password" value={hasPassword ? '••••••••••' : ''} placeholder="Chưa đặt mật khẩu" readOnly disabled />
                    {hasPassword
                      ? <Button variant="secondary" icon="key-round" onClick={() => setShowPasswordForm(true)}>Đổi mật khẩu</Button>
                      : <Button variant="secondary" icon="mail" disabled={!security || resetBusy} onClick={() => void handleForgotPassword()}>{resetBusy ? 'Đang gửi mã…' : 'Quên mật khẩu'}</Button>}
                  </div>
                </Field>
              )
            : (
                <div className="flex flex-col gap-4" onKeyDown={(e) => { if (e.key === 'Enter' && !passwordBusy) void handleChangePassword() }}>
                  <div className="tc-label">Đổi mật khẩu</div>
                  {passwordFormError && <Alert tone="danger" title="Không đổi được mật khẩu">{passwordFormError}</Alert>}
                  <PasswordInput label="Mật khẩu hiện tại" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} error={passwordErrors.currentPassword} disabled={passwordBusy} show={showPassword} onToggleShow={() => setShowPassword((v) => !v)} />
                  <PasswordInput label="Mật khẩu mới" placeholder="Ít nhất 8 ký tự, có chữ hoa, chữ thường và số" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} error={passwordErrors.newPassword} disabled={passwordBusy} show={showPassword} onToggleShow={() => setShowPassword((v) => !v)} />
                  <PasswordInput label="Nhập lại mật khẩu mới" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} error={passwordErrors.confirm} disabled={passwordBusy} show={showPassword} onToggleShow={() => setShowPassword((v) => !v)} />
                  <div className="flex gap-3">
                    <Button size="lg" icon="key-round" disabled={passwordBusy} onClick={() => void handleChangePassword()}>{passwordBusy ? 'Đang đổi…' : 'Cập nhật mật khẩu'}</Button>
                    <Button size="lg" variant="ghost" disabled={passwordBusy} onClick={() => { resetPasswordForm(); setShowPasswordForm(false) }}>Huỷ</Button>
                  </div>
                </div>
              )}

          <div className="flex flex-col gap-2" style={{ paddingTop: 'var(--sp-4)', borderTop: 'var(--bw) solid var(--border-subtle)' }}>
            <Switch
              checked={security?.twoFactorEnabled ?? false}
              disabled={!security || !hasPassword}
              onChange={(e) => setTwoFactorTarget(e.target.checked)}
              label="Xác thực hai lớp qua email"
            />
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              {hasPassword
                ? 'Khi bật, mỗi lần đăng nhập bằng mật khẩu bạn phải nhập thêm mã 6 số gửi tới email. Đăng nhập bằng Google không cần mã.'
                : 'Tài khoản chỉ đăng nhập bằng Google — Google đã xác thực email nên không cần thêm lớp này.'}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <Switch
              checked={security?.loginAlertEnabled ?? false}
              disabled={!security || loginAlertBusy}
              onChange={(e) => void handleToggleLoginAlert(e.target.checked)}
              label="Email cảnh báo khi có đăng nhập lạ"
            />
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              Gửi email tới {security?.email ?? 'email đăng nhập'} khi tài khoản được đăng nhập từ thiết bị chưa từng dùng — áp dụng cả đăng nhập bằng mật khẩu và Google.
            </span>
          </div>
        </Card>

        <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3>Thiết bị đang đăng nhập</h3>
              <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                Thấy thiết bị lạ? Đăng xuất nó rồi đổi mật khẩu.
              </p>
            </div>
            {otherSessions.length > 0 && (
              <Button variant="secondary" size="sm" icon="log-out" disabled={sessionBusyId !== null} onClick={() => void handleRevokeOthers()}>
                Đăng xuất tất cả thiết bị khác
              </Button>
            )}
          </div>

          {sessionsError && <Alert tone="danger" title="Không tải được thiết bị">{sessionsError}</Alert>}
          {sessionsLoading && sessions.length === 0 && (
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải danh sách thiết bị…</span>
          )}

          {sessions.map((session) => (
            <div
              key={session.sessionId}
              className="flex items-center gap-4 flex-wrap"
              style={{ paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
            >
              <span
                className="inline-flex items-center justify-center"
                style={{ width: 40, height: 40, flex: '0 0 auto', borderRadius: 'var(--r-md)', background: session.current ? 'var(--brand-tint-strong)' : 'var(--bg-sunken)', color: session.current ? 'var(--teal-700)' : 'var(--text-muted)' }}
              >
                <Icon name={session.deviceType === 'MOBILE' ? 'smartphone' : 'monitor'} size={20} />
              </span>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <strong style={{ fontSize: 'var(--fs-body)' }}>{session.deviceLabel}</strong>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                  {[session.app ? APP_LABEL[session.app] ?? session.app : null, session.ipAddress ? `IP ${session.ipAddress}` : null, session.current ? 'đang dùng' : `hoạt động ${relativeTime(session.lastActiveAt)}`].filter(Boolean).join(' · ')}
                </div>
                <div className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)', marginTop: 2 }}>
                  Đăng nhập lúc {formatShortDateTime(session.startedAt)}
                </div>
              </div>
              {session.current
                ? <Badge tone="success" icon="check">Thiết bị này</Badge>
                : (
                    <Button variant="ghost" size="sm" icon="log-out" disabled={sessionBusyId !== null} onClick={() => void handleRevoke(session)}>
                      {sessionBusyId === session.sessionId ? 'Đang đăng xuất…' : 'Đăng xuất'}
                    </Button>
                  )}
            </div>
          ))}

          {!sessionsLoading && !sessionsError && otherSessions.length === 0 && sessions.length > 0 && (
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chỉ có thiết bị này đang đăng nhập.</span>
          )}
        </Card>
      </div>

      <div className="tc-sticky-rail flex flex-col gap-5">
        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="flex items-center justify-between gap-2">
            <div className="tc-label">Mức bảo mật tài khoản</div>
            {security && <span className="tc-num" style={{ fontWeight: 'var(--fw-black)' }}>{score}/{checklist.length}</span>}
          </div>
          {security && (
            <div className="tc-progress" aria-hidden="true"><span style={{ width: `${(score / checklist.length) * 100}%` }} /></div>
          )}
          {checklist.map((item) => (
            <div key={item.label} className="flex gap-3 items-start">
              <Icon name={item.ok ? 'circle-check' : 'circle-alert'} size={18} style={{ flex: '0 0 auto', marginTop: 2, color: item.ok ? 'var(--success)' : 'var(--warning)' }} />
              <div style={{ minWidth: 0 }}>
                <strong style={{ fontSize: 'var(--fs-sm)' }}>{item.label}</strong>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{item.hint}</div>
              </div>
            </div>
          ))}
          {security && (
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', paddingTop: 'var(--sp-2)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
              Tài khoản tạo ngày {formatDate(security.createdAt)}
            </div>
          )}
        </Card>

        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
          <div className="tc-label">Thiết bị</div>
          <div className="flex items-baseline gap-2">
            <strong className="tc-num" style={{ fontSize: 'var(--fs-h2)' }}>{sessions.length}</strong>
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>thiết bị đang đăng nhập</span>
          </div>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            Thiết bị bị đăng xuất từ xa sẽ phải đăng nhập lại trong vài phút tới.
          </span>
        </Card>

        <Alert tone="info" title="Mẹo giữ tài khoản an toàn">
          Không chia sẻ mã gửi qua email hay SMS với bất kỳ ai — TaskConnect không bao giờ hỏi mã này qua điện thoại hoặc tin nhắn.
        </Alert>
      </div>

      {passwordChangedNotice && (
        <PasswordChangedDialog
          onConfirm={() => {
            useAuthStore.getState().logout()
            navigate('/dang-nhap', { state: { justReset: true }, replace: true })
          }}
        />
      )}

      {showEmailDialog && security && (
        <EmailChangeDialog
          currentEmail={security.email}
          onClose={() => setShowEmailDialog(false)}
          onChanged={(newEmail) => {
            onSecurityChange({ ...security, email: newEmail })
            setShowEmailDialog(false)
            useToastStore.getState().pushToast('success', 'Đã đổi email thành công.')
          }}
        />
      )}

      {twoFactorTarget !== null && (
        <TwoFactorDialog
          enable={twoFactorTarget}
          onClose={() => setTwoFactorTarget(null)}
          onDone={(next) => {
            onSecurityChange(next)
            setTwoFactorTarget(null)
            useToastStore.getState().pushToast('success', next.twoFactorEnabled ? 'Đã bật xác thực hai lớp qua email.' : 'Đã tắt xác thực hai lớp.')
          }}
        />
      )}
    </div>
  )
}

/** Bao sau khi doi mat khau: backend da thu hoi moi phien (ke ca may nay), bam xac nhan de ve trang dang nhap. */
function PasswordChangedDialog({ onConfirm }: { onConfirm: () => void }) {
  useLockBodyScroll(true)
  return (
    <DialogViewport>
      <Dialog
        title="Đã đổi mật khẩu"
        subtitle="Bạn đã được đăng xuất khỏi tất cả thiết bị. Hãy đăng nhập lại bằng mật khẩu mới."
        onClose={onConfirm}
        style={{ maxWidth: 480 }}
        footer={<Button style={{ flex: 1 }} icon="log-in" onClick={onConfirm}>Đăng nhập lại</Button>}
      />
    </DialogViewport>
  )
}

/** Hoi mat khau hien tai truoc khi bat/tat xac thuc hai lop. */
function TwoFactorDialog({ enable, onClose, onDone }: { enable: boolean, onClose: () => void, onDone: (next: SecuritySettingsResponse) => void }) {
  useLockBodyScroll(true)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleConfirm = async () => {
    if (!password) {
      setError('Nhập mật khẩu hiện tại.')
      return
    }
    setBusy(true)
    setError('')
    try {
      onDone(await updateTwoFactor(enable, password))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogViewport>
      <Dialog
        title={enable ? 'Bật xác thực hai lớp' : 'Tắt xác thực hai lớp'}
        subtitle={enable ? 'Mỗi lần đăng nhập bằng mật khẩu sẽ cần thêm mã gửi qua email.' : 'Tài khoản sẽ chỉ còn được bảo vệ bằng mật khẩu.'}
        onClose={busy ? undefined : onClose}
        style={{ maxWidth: 480 }}
        footer={(
          <>
            <Button variant="ghost" style={{ flex: 1 }} disabled={busy} onClick={onClose}>Huỷ</Button>
            <Button variant={enable ? 'primary' : 'danger'} style={{ flex: 1 }} icon="shield-check" disabled={busy} onClick={() => void handleConfirm()}>
              {busy ? 'Đang lưu…' : enable ? 'Bật' : 'Tắt'}
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-4" onKeyDown={(e) => { if (e.key === 'Enter' && !busy) void handleConfirm() }}>
          <PasswordInput label="Mật khẩu hiện tại" value={password} onChange={(e) => setPassword(e.target.value)} error={error} disabled={busy} show={show} onToggleShow={() => setShow((v) => !v)} />
          <Alert tone="info" title="Điều gì xảy ra sau đó">
            {enable
              ? 'Thiết bị đang đăng nhập không bị ảnh hưởng. Lần đăng nhập tới, sau khi nhập đúng mật khẩu bạn sẽ được hỏi mã 6 số.'
              : 'Bạn có thể bật lại bất cứ lúc nào trong Cài đặt → Tài khoản & bảo mật.'}
          </Alert>
        </div>
      </Dialog>
    </DialogViewport>
  )
}

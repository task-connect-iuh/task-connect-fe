import { Navigate, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../../../features/auth/AuthLayout.tsx'
import { PhoneVerificationFlow } from '../../../features/auth/PhoneVerificationFlow.tsx'
import { logout as logoutRequest, updatePhone } from '../../../api/auth.ts'
import { broadcastLogout } from '../../../stores/authBroadcast.ts'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { useProfileStore } from '../../../stores/useProfileStore.ts'
import { useTaskerSkillsBadgeStore } from '../../../stores/useTaskerSkillsBadgeStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'

/**
 * Man hinh yeu cau xac minh so dien thoai qua Firebase Phone Auth - cong BAT BUOC, khong con
 * nut "Bo qua". Dieu huong toi day tu finishLoginAndRedirect() (xem GuestGuard.tsx) khi
 * TokenResponse.needsPhoneVerification === true, va RoleGuard.tsx tiep tuc chan ve day o moi
 * trang khac trong app cho den khi xac minh xong - tai khoan chua xac minh SDT khong vao
 * duoc he thong du dang nhap lai bao nhieu lan hay go thang URL nao. Khong boc RoleGuard (day
 * khong phai route phan quyen theo vai tro), chi tu kiem tra co session hay khong o duoi de
 * chan truy cap truc tiep khi chua dang nhap.
 */
export function PhoneVerificationGatePage() {
  const navigate = useNavigate()
  const session = useAuthStore((state) => state.session)

  if (!session) {
    return <Navigate to="/dang-nhap" replace />
  }

  // Go co needsPhoneVerification (xem useAuthStore.ts) ngay khi xac minh xong - RoleGuard/
  // GuestGuard doc co nay de biet nguoi dung da duoc vao he thong hay chua, xem
  // RoleGuard.tsx/GuestGuard.tsx.
  const handleVerified = async (phoneLocal: string, firebaseIdToken: string) => {
    await updatePhone(phoneLocal, firebaseIdToken)
    useAuthStore.getState().clearPhoneVerificationGate()
    useToastStore.getState().pushToast('success', 'Đã xác minh số điện thoại.')
    navigate('/tong-quan', { replace: true })
  }

  const handleBackToLogin = async () => {
    try {
      await logoutRequest()
    } catch {
      // Dang xuat la thao tac phia client - loi mang khong ngan nguoi dung thoat.
    }
    useAuthStore.getState().logout()
    useProfileStore.getState().setProfile(null)
    useTaskerSkillsBadgeStore.getState().setSkills(null)
    broadcastLogout()
    navigate('/dang-nhap', { replace: true })
  }

  return (
    <AuthLayout variant="login">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', fontWeight: 'var(--fw-black)', color: 'var(--text-title)' }}>
            Xác minh số điện thoại
          </h2>
          <p className="m-0" style={{ color: 'var(--text-muted)' }}>
            Bạn cần xác minh số điện thoại để tiếp tục sử dụng TaskConnect.
          </p>
        </div>

        <PhoneVerificationFlow onVerified={handleVerified} />

        {/* Khong dung <Link to="/dang-nhap"> duoc: con session thi GuestGuard day nguoc ve
            day. "Quay lai" o cong nay = dang xuat that su, giong handleLogout cua AppShell. */}
        <button
          type="button"
          onClick={() => void handleBackToLogin()}
          className="tc-press cursor-pointer border-0 bg-transparent p-0"
          style={{ alignSelf: 'center', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', fontWeight: 'var(--fw-bold)' }}
        >
          Quay lại đăng nhập
        </button>
      </div>
    </AuthLayout>
  )
}

import { Link } from 'react-router-dom'
import logoInverse from '@ds/assets/logo-lockup-inverse.svg'
import logoMarkInverse from '@ds/assets/logo-mark-inverse.svg'
import { Button } from '@ds/components/core/Button'
import { useAuthStore } from '../../stores/useAuthStore.ts'

/**
 * Thanh dau trang cho cac trang cong khai danh cho khach (che do khach, 2026-11-12): logo ve trang chu + nut dang
 * nhap/dang ky, hoac "Vao Tong quan" neu da co session (trang khach van mo duoc khi da dang nhap). Cung dai mau teal-900
 * voi LandingPage.tsx de dong bo giao dien.
 */
export function PublicTopBar() {
  const hasSession = useAuthStore((state) => state.session !== null)

  return (
    <div style={{ background: 'var(--teal-900)' }}>
      <div className="max-w-container mx-auto flex items-center gap-4 px-4 md:px-8 py-3">
        <Link to="/" aria-label="Về trang chủ TaskConnect" className="flex items-center">
          <img src={logoInverse} alt="TaskConnect" className="tc-hide-sm" style={{ height: 56 }} />
          <img src={logoMarkInverse} alt="TaskConnect" className="tc-show-sm" style={{ height: 40 }} />
        </Link>
        <div className="flex-1" />
        {hasSession ? (
          <Link to="/tong-quan"><Button variant="primary" size="sm">Vào Tổng quan</Button></Link>
        ) : (
          <>
            <Link to="/dang-nhap" style={{ color: 'var(--on-deep)', fontWeight: 'var(--fw-bold)', fontSize: 'var(--fs-sm)' }}>Đăng nhập</Link>
            <Link to="/dang-ky"><Button variant="primary" size="sm">Đăng ký miễn phí</Button></Link>
          </>
        )}
      </div>
    </div>
  )
}

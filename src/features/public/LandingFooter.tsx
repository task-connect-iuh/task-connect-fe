import type { MouseEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import logoInverse from '@ds/assets/logo-lockup-inverse.svg'
import type { LandingNavItem } from './LandingHeader.tsx'
import { scrollToSection } from './useScrollState.ts'

/** Mot cot link cua footer: tieu de .tc-label + danh sach link doc. */
function FooterColumn({ title, children }: { title: string, children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <span className="tc-label" style={{ color: 'var(--on-deep)' }}>{title}</span>
      <ul className="m-0 p-0 flex flex-col gap-3" style={{ listStyle: 'none' }}>{children}</ul>
    </div>
  )
}

/**
 * Footer nen teal dam nhieu cot cua trang chu (2026-11-12, tham khao bo cuc footer pingme.click theo yeu cau nguoi dung): cot
 * thuong hieu + mo ta, cot "Kham pha" (cuon toi section tren trang), "Tai khoan", "Phap ly", hang cuoi la ghi chu cong khai phi
 * (DS: phi phai noi ro tai cho) + ban quyen. Noi dung chi gom tinh nang/trang that su ton tai.
 */
export function LandingFooter({ sections, hasSession }: { sections: LandingNavItem[], hasSession: boolean }) {
  const onSectionClick = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault()
    scrollToSection(id)
  }

  return (
    <footer style={{ background: 'var(--teal-900)', color: 'var(--on-deep-muted)' }}>
      <div className="max-w-container mx-auto px-4 md:px-8" style={{ paddingTop: 'var(--sp-16)', paddingBottom: 'calc(var(--sp-16) + var(--sp-8))' }}>
        <div className="tc-footer-grid">
          <div className="flex flex-col gap-4" style={{ maxWidth: 'calc(var(--content-max) * 0.62)' }}>
            <Link to="/" className="tc-logo-link self-start" aria-label="TaskConnect - trang chủ">
              <img src={logoInverse} alt="TaskConnect" style={{ height: 'var(--sp-16)' }} />
            </Link>
            <p className="m-0" style={{ fontSize: 'var(--fs-sm)', lineHeight: 'var(--lh-body)' }}>
              Nền tảng kết nối người cần sửa chữa điện, nước với Tasker đã xác minh CCCD và chứng chỉ nghề. Tiền công có thể được giữ qua PayOS đến khi công việc hoàn tất.
            </p>
          </div>
          <FooterColumn title="Khám phá">
            {sections.map((item) => (
              <li key={item.label}>
                {item.sectionId
                  ? <a href={`#${item.sectionId}`} className="tc-footer-link" onClick={(e) => onSectionClick(e, item.sectionId as string)}>{item.label}</a>
                  : <Link to={item.to ?? '/'} className="tc-footer-link">{item.label}</Link>}
              </li>
            ))}
          </FooterColumn>
          <FooterColumn title="Tài khoản">
            {hasSession
              ? <li><Link to="/tong-quan" className="tc-footer-link">Vào Tổng quan</Link></li>
              : (
                  <>
                    <li><Link to="/dang-ky" className="tc-footer-link">Tạo tài khoản</Link></li>
                    <li><Link to="/dang-nhap" className="tc-footer-link">Đăng nhập</Link></li>
                    <li><Link to="/quen-mat-khau" className="tc-footer-link">Quên mật khẩu</Link></li>
                  </>
                )}
          </FooterColumn>
          <FooterColumn title="Pháp lý">
            <li><Link to="/dieu-khoan" className="tc-footer-link">Điều khoản sử dụng</Link></li>
            <li><Link to="/chinh-sach-quyen-rieng-tu" className="tc-footer-link">Chính sách quyền riêng tư</Link></li>
          </FooterColumn>
        </div>

        <div
          className="flex flex-col md:flex-row md:items-center justify-between gap-4"
          style={{ marginTop: 'var(--sp-12)', paddingTop: 'var(--sp-6)', borderTop: 'var(--bw-hair) solid var(--teal-700)', fontSize: 'var(--fs-xs)', lineHeight: 'var(--lh-xs)' }}
        >
          <p className="m-0" style={{ maxWidth: 'var(--content-max)' }}>
            <strong style={{ color: 'var(--on-deep)' }}>Về phí và thanh toán:</strong> tạo tài khoản và đăng việc không mất phí. Phí nền tảng 8% do Tasker chịu, chỉ tính khi công việc hoàn tất. Thanh toán giữ qua hệ thống được xử lý bởi cổng PayOS.
          </p>
          <span className="flex-none">© 2026 TaskConnect. Kết nối đúng người, đúng việc.</span>
        </div>
      </div>
    </footer>
  )
}

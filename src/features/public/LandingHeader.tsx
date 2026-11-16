import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import logoInverse from '@ds/assets/logo-lockup-inverse.svg'
import logoMarkInverse from '@ds/assets/logo-mark-inverse.svg'
import { Button } from '@ds/components/core/Button'
import { Icon } from '@ds/components/core/Icon'
import { scrollToSection, useScrolledPast, useScrollSpy } from './useScrollState.ts'

export interface LandingNavItem {
  /** id section tren cung trang (cuon toi) - hoac de trong va dung `to` cho link sang trang khac. */
  sectionId?: string
  to?: string
  label: string
}

/**
 * Header trang chu (2026-11-12, tham khao co che header pingme.click theo yeu cau nguoi dung): DINH tren cung khi cuon (sticky),
 * muc menu to sang theo section dang xem (scroll-spy), hover co nen bo tron. Khac ban tham khao theo yeu cau: thanh ngang tran
 * man hinh, nen dac --teal-900, chi co vien phan cach o duoi (khong bo tron/vien thuoc); cuon qua 24px them --shadow-overlay.
 * Khong kinh mo/blur (DS cam). Duoi 900px menu gon vao nut.
 */
export function LandingHeader({ items, hasSession }: { items: LandingNavItem[], hasSession: boolean }) {
  const scrolled = useScrolledPast(24)
  const activeId = useScrollSpy(items.map((item) => item.sectionId).filter((id): id is string => Boolean(id)))
  const [menuOpen, setMenuOpen] = useState(false)

  // Mo rong man hinh qua moc menu day du thi tu dong dong menu gon.
  useEffect(() => {
    const media = window.matchMedia('(min-width: 900px)')
    const onChange = () => { if (media.matches) setMenuOpen(false) }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const onSectionClick = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault()
    setMenuOpen(false)
    scrollToSection(id)
  }

  const renderItem = (item: LandingNavItem, variant: 'bar' | 'menu') => {
    const className = `${variant === 'bar' ? 'tc-landing-navlink' : 'tc-landing-menulink'}${item.sectionId && item.sectionId === activeId ? ' is-active' : ''}`
    if (item.sectionId) {
      const id = item.sectionId
      return (
        <a key={item.label} href={`#${id}`} className={className} aria-current={id === activeId ? 'location' : undefined} onClick={(e) => onSectionClick(e, id)}>
          {item.label}
        </a>
      )
    }
    return <Link key={item.label} to={item.to ?? '/'} className={className} onClick={() => setMenuOpen(false)}>{item.label}</Link>
  }

  return (
    <header className={`tc-landing-header${scrolled || menuOpen ? ' is-scrolled' : ''}`}>
      <div className="tc-landing-header__bar">
        <Link to="/" className="tc-logo-link flex-none" aria-label="TaskConnect - trang chủ">
          <img src={logoInverse} alt="TaskConnect" className="tc-hide-sm" style={{ height: 'calc(var(--sp-12) + var(--sp-2))' }} />
          <img src={logoMarkInverse} alt="TaskConnect" className="tc-show-sm" style={{ height: 'var(--sp-8)' }} />
        </Link>
        <nav className="tc-landing-nav items-center gap-1" aria-label="Điều hướng trang chủ" style={{ marginInline: 'auto' }}>
          {items.map((item) => renderItem(item, 'bar'))}
        </nav>
        <div className="flex items-center gap-3 flex-none" style={{ marginLeft: 'auto' }}>
          {hasSession ? (
            <Link to="/tong-quan"><Button variant="primary" size="sm" icon="gauge">Vào Tổng quan</Button></Link>
          ) : (
            <>
              <Link to="/dang-nhap" className="tc-landing-navlink tc-hide-xs">Đăng nhập</Link>
              <Link to="/dang-ky"><Button variant="primary" size="sm" iconAfter="arrow-up-right">Đăng ký</Button></Link>
            </>
          )}
          <button
            type="button"
            className="tc-landing-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="tc-landing-menu"
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? 'x' : 'menu'} size={20} />
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id="tc-landing-menu" className="tc-landing-menu" aria-label="Điều hướng trang chủ">
          {items.map((item) => renderItem(item, 'menu'))}
          {!hasSession && <Link to="/dang-nhap" className="tc-landing-menulink" onClick={() => setMenuOpen(false)}>Đăng nhập</Link>}
        </nav>
      )}
    </header>
  )
}

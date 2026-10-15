import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logoInverse from '@ds/assets/logo-lockup-inverse.svg'
import { Avatar } from '@ds/components/core/Avatar'
import { Icon } from '@ds/components/core/Icon'
import { IconButton } from '@ds/components/core/IconButton'
import { RoleSwitcher } from '@ds/components/navigation/RoleSwitcher'
import { logout as logoutRequest } from '../api/auth.ts'
import { getMyProfile } from '../api/users.ts'
import { broadcastLogout } from '../stores/authBroadcast.ts'
import { useAuthStore } from '../stores/useAuthStore.ts'
import { useProfileStore } from '../stores/useProfileStore.ts'
import { useToastStore } from '../stores/useToastStore.ts'
import { Tooltip } from './Tooltip.tsx'

interface NavItem {
  value: string
  label: string
  icon: string
  /** Co route that thi bam duoc; khong co nghia man do chua xay dung (hien mo, khong bam duoc). */
  to?: string
}

const OVERVIEW_NAV: NavItem[] = [
  { value: 'overview', label: 'Tổng quan', icon: 'gauge', to: '/tong-quan' },
]

// "Dang viec" va "Viec cua toi" (wired) chi thuoc ve Poster - Tasker chua co man UC10/11
// (tim/ung tuyen viec, xem docs/PROGRESS-TASK-POSTER-MODULE.md) nen khong dung chung duoc
// muc "jobs" wired voi Poster, phai tach rieng khoi REST_NAV.
const POSTER_ONLY_NAV: NavItem[] = [
  { value: 'post', label: 'Đăng việc', icon: 'file-plus-2', to: '/dang-viec' },
  { value: 'jobs', label: 'Việc của tôi', icon: 'clipboard-list', to: '/viec-cua-toi' },
  // Da noi route that (SuggestedTaskersPage.tsx) - truoc day khong co `to` nen hien "Sap ra
  // mat" (span, bam khong di dau), da lam nguoi dung tuong tab nay chua lam. Xem
  // PROGRESS-AI-MATCHING-MODULE.md.
  { value: 'matches', label: 'Tasker gợi ý', icon: 'radar', to: '/goi-y-tasker' },
]

const REST_NAV: NavItem[] = [
  { value: 'chat', label: 'Tin nhắn', icon: 'message-square', to: '/tin-nhan' },
  { value: 'profile', label: 'Hồ sơ', icon: 'user-round', to: '/ho-so' },
]

// Chi Tasker moi can xac thuc danh tinh va khai bao ky nang (xem docs/PROGRESS-FE-USER-MODULE.md
// "KYC Tasker-only") - Task Poster khong thay muc nay. Xac thuc danh tinh (KYC, UC05) va
// Ky nang + chung chi hanh nghe (UC04) la hai trang/route rieng (xem KycPage.tsx va
// TaskerSkillsPage.tsx) - truoc day tung gop chung mot trang, nay tach lai theo yeu cau
// tach giao dien xac thuc cong viec. "jobs" gop chung value voi POSTER_ONLY_NAV (cung tro ve
// "/viec-cua-toi", JobsPage.tsx tu re nhanh theo activeRole) de active-tab hoat dong dung ca
// 2 vai tro. "feed" (UC10, TaskerFeedPage.tsx) la man rieng cua Tasker, Poster khong co.
// "earnings" (UC12/UC13, Checkpoint 10) thay vi tri nut "Xem ví"/"Mở ví" truoc day luon bi khoa
// (disabled, title="Ví chưa khả dụng") o TaskerJobsPage.tsx/PostAssignmentFlow.tsx - rut tien tu
// do da bi thay bang he thong tu dong chi tra (Checkpoint 8/9), nen khong con "vi" nao de Tasker
// tu mo/rut nua, chi con so theo doi thu nhap (ThuNhapPage.tsx).
const TASKER_ONLY_NAV: NavItem[] = [
  { value: 'feed', label: 'Tìm việc', icon: 'search', to: '/tim-viec' },
  { value: 'jobs', label: 'Việc của tôi', icon: 'clipboard-list', to: '/viec-cua-toi' },
  { value: 'earnings', label: 'Thu nhập', icon: 'hand-coins', to: '/thu-nhap' },
  { value: 'kyc', label: 'Xác thực danh tính', icon: 'shield-check', to: '/xac-thuc-danh-tinh' },
  { value: 'skills', label: 'Kỹ năng & chứng chỉ', icon: 'hard-hat', to: '/ho-so-nang-luc' },
]

// Nut mui ten cuon nav - dung teal dam (--teal-800 nen, --teal-600 vien), CUNG tong voi pill
// tab dang active ben duoi, khong dung amber: theo guardrail 5 cua CLAUDE.md, amber chi danh
// cho tien (escrow/giai ngan/vi), dat len nut thuong la sai du la yeu cau tu nguoi dung.
const NAV_ARROW_STYLE = { background: 'var(--teal-800)', border: 'var(--bw) solid var(--teal-600)', color: 'var(--on-deep)' }

interface AppShellProps {
  navValue: string
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  /**
   * Cho phep thu gon/mo lai toan bo thanh tren (logo, nav, page header) bang 1 nut chevron -
   * chi bat o man can toi da chieu cao doc cho noi dung ben duoi (vd khung chat o InboxPage.tsx).
   * Mac dinh false/khong truyen: khong hien nut, hanh vi y het truoc day, khong doi gi cho cac
   * man khac.
   */
  collapsibleHeader?: boolean
  /**
   * Thay toan bo noi dung mac dinh (h1 title + subtitle + actions) trong thanh header trang
   * bang noi dung tuy bien - van dung chung khung <header> nen trang full-bleed + border-bottom
   * co san (vd TaskDetailPage.tsx: breadcrumb + tieu de + tag + nut + lifecycle), tranh tao
   * them 1 Card rieng trong `children` se bi gian cach/bo goc boi khung max-w-container py-8
   * cua `children` (2026-10-06, yeu cau nguoi dung: nen trang phai full-bleed, khong ho phia
   * tren). title/subtitle/actions bi bo qua khi prop nay duoc truyen.
   */
  headerContent?: ReactNode
}

/**
 * Khung ung dung dung chung cho man hinh sau dang nhap: thanh tren teal dam (logo, doi
 * vai tro, thong bao, tai khoan) + hang nav + page header + noi dung. Viet lai bang
 * component that cua @ds (khong import thang duoc @ds/ui_kits/shared/WebShell.jsx - file do
 * chi la tham khao bo cuc cho ban demo standalone, dung bien global window.*, khong phai
 * module ES that). Xem 20-design-system.md "Khung bo cuc chuan".
 */
export function AppShell({ navValue, title, subtitle, actions, children, collapsibleHeader, headerContent }: AppShellProps) {
  const navigate = useNavigate()
  // Chi co y nghia khi collapsibleHeader=true (nut chevron chi hien luc do) - cac man khac
  // khong truyen prop nay nen bien nay luon false, khong anh huong gi.
  const [headerCollapsed, setHeaderCollapsed] = useState(false)
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const roleSwitcherValue = activeRole === 'tasker' ? 'tasker' : 'poster'
  const nav = activeRole === 'tasker'
    ? [...OVERVIEW_NAV, ...REST_NAV, ...TASKER_ONLY_NAV]
    : [...OVERVIEW_NAV, ...POSTER_ONLY_NAV, ...REST_NAV]

  const profile = useProfileStore((state) => state.profile)

  // AppShell duoc moi trang tu dung lai (khong phai layout route ben ngoai <Routes>), nen
  // remount moi lan chuyen trang - chi goi GET /users/me MOT LAN cho ca phien nho vao guard
  // "if (profile)" (store la singleton, song qua cac lan remount). Loi (vd chua co ho so,
  // USR-404-PROFILE_NOT_FOUND) bo qua trong im lang - avatar rieng ve "Tai khoan" mac dinh.
  useEffect(() => {
    if (profile) return
    getMyProfile().then((response) => useProfileStore.getState().setProfile(response)).catch(() => {})
  }, [profile])

  const navRef = useRef<HTMLElement>(null)
  const [navScroll, setNavScroll] = useState({ left: false, right: false })

  const updateNavScroll = () => {
    const el = navRef.current
    if (!el) return
    setNavScroll({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    })
  }

  useEffect(() => {
    updateNavScroll()
    window.addEventListener('resize', updateNavScroll)
    return () => window.removeEventListener('resize', updateNavScroll)
  }, [nav.length])

  const scrollNav = (direction: 1 | -1) => {
    navRef.current?.scrollBy({ left: direction * 220, behavior: 'smooth' })
  }

  const handleLogout = async () => {
    try {
      await logoutRequest()
    } catch {
      // Dang xuat la thao tac don phia client - loi mang o day khong ngan nguoi dung thoat.
    }
    useAuthStore.getState().logout()
    useProfileStore.getState().setProfile(null)
    // Bao cac tab khac cung trinh duyet biet vua dang xuat - xem authBroadcast.ts.
    broadcastLogout()
    useToastStore.getState().pushToast('success', 'Đã đăng xuất.')
    navigate('/dang-nhap', { replace: true })
  }

  const showHeader = !collapsibleHeader || !headerCollapsed

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-app)' }}>
      {showHeader && (
      <>
      <div style={{ background: 'var(--teal-900)' }}>
        <div className="max-w-container mx-auto flex items-center gap-4 px-4 md:px-8" style={{ minHeight: 96 }}>
          <Link to="/tong-quan" className="tc-logo-link">
            <img src={logoInverse} alt="TaskConnect" style={{ height: 80 }} />
          </Link>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <RoleSwitcher value={roleSwitcherValue} onChange={setActiveRole} compact />
            <Tooltip label="Thông báo">
              <IconButton icon="bell" label="Thông báo" size="sm" style={{ color: 'var(--on-deep)' }} />
            </Tooltip>
            <Avatar name={profile?.fullName || 'Tài khoản'} src={profile?.avatarUrl ?? undefined} size={36} />
            <Tooltip label="Đăng xuất">
              <IconButton icon="log-out" label="Đăng xuất" size="sm" style={{ color: 'var(--on-deep)' }} onClick={handleLogout} />
            </Tooltip>
          </div>
        </div>
        <div className="max-w-container mx-auto px-4 md:px-8 pb-2">
          <div className="relative flex items-center gap-1">
            {navScroll.left && (
              <IconButton
                icon="chevron-left"
                label="Cuộn menu sang trái"
                size="sm"
                variant="ghost"
                className="flex-none"
                style={NAV_ARROW_STYLE}
                onClick={() => scrollNav(-1)}
              />
            )}
            <nav
              ref={navRef}
              className="flex gap-1 tc-scroll-hidden"
              style={{ overflowX: 'auto', scrollbarWidth: 'none' }}
              onScroll={updateNavScroll}
            >
              {nav.map((item) => {
                const active = item.value === navValue
                const style = {
                  display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', minHeight: 44, padding: '0 var(--sp-4)',
                  borderRadius: 'var(--r-md)', border: `var(--bw) solid ${active ? 'var(--teal-600)' : 'transparent'}`,
                  background: active ? 'var(--teal-800)' : 'transparent',
                  color: active ? 'var(--on-deep)' : 'var(--on-deep-muted)',
                  fontSize: 'var(--fs-body)', fontWeight: active ? 'var(--fw-bold)' : 'var(--fw-medium)',
                  whiteSpace: 'nowrap' as const, flex: '0 0 auto',
                  opacity: item.to ? 1 : 0.5,
                  cursor: item.to ? 'pointer' : 'default',
                }

                if (!item.to) {
                  return (
                    <span key={item.value} style={style} title="Sắp ra mắt">
                      <Icon name={item.icon} size={17} />{item.label}
                    </span>
                  )
                }

                return (
                  <Link key={item.value} to={item.to} style={style}>
                    <Icon name={item.icon} size={17} />{item.label}
                  </Link>
                )
              })}
            </nav>
            {navScroll.right && (
              <>
                <span
                  className="absolute pointer-events-none"
                  style={{ right: 44, top: 0, bottom: 0, width: 32, background: 'linear-gradient(to right, transparent, var(--teal-900))' }}
                />
                <IconButton
                  icon="chevron-right"
                  label="Cuộn menu sang phải"
                  size="sm"
                  variant="ghost"
                  className="flex-none"
                  style={NAV_ARROW_STYLE}
                  onClick={() => scrollNav(1)}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <header style={{ background: 'var(--surface-card)', borderBottom: 'var(--bw) solid var(--border)' }}>
        <div className="max-w-container mx-auto px-4 md:px-8 py-5">
          {headerContent ?? (
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <h1 style={{ fontSize: 'var(--fs-h2)' }}>{title}</h1>
                {subtitle && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 2 }}>{subtitle}</p>}
              </div>
              {actions}
            </div>
          )}
        </div>
      </header>
      </>
      )}

      {collapsibleHeader && (
        <div
          className="flex items-center justify-center"
          style={{ padding: 'var(--sp-1) 0' }}
        >
          <IconButton
            icon={headerCollapsed ? 'chevron-down' : 'chevron-up'}
            label={headerCollapsed ? 'Mở lại thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            size="sm"
            variant="outline"
            style={{ borderRadius: 'var(--r-pill)', width: 28, height: 28 }}
            onClick={() => setHeaderCollapsed((collapsed) => !collapsed)}
          />
        </div>
      )}

      <div
        className={`max-w-container mx-auto w-full px-4 md:px-8 pb-8 ${collapsibleHeader ? 'pt-4' : 'py-8'}`}
        style={{ boxSizing: 'border-box' }}
      >
        {children}
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logoInverse from '@ds/assets/logo-lockup-inverse.svg'
import logoMarkInverse from '@ds/assets/logo-mark-inverse.svg'
import { Icon } from '@ds/components/core/Icon'
import { IconButton } from '@ds/components/core/IconButton'
import { Badge } from '@ds/components/core/Badge'
import { RoleSwitcher } from '@ds/components/navigation/RoleSwitcher'
import { logout as logoutRequest } from '../api/auth.ts'
import { getMyProfile, getMySkills } from '../api/users.ts'
import type { KycStatus, TaskerSkillResponse } from '../api/users.ts'
import { getUnreadNotificationCount } from '../api/notifications.ts'
import { getInbox } from '../api/chat.ts'
import { getMyApplications, getMyPlatformFeeObligations, getMyTasks } from '../api/tasks.ts'
import { listComplaintsAsPoster, listComplaintsAsTasker } from '../api/complaint.ts'
import { useAppShellSocket } from '../features/notifications/useAppShellSocket.ts'
import { NotificationPanel } from '../features/notifications/NotificationPanel.tsx'
import { posterNeedsAction, taskerNeedsActionCount } from '../features/tasks/needsAction.ts'
import { broadcastLogout } from '../stores/authBroadcast.ts'
import { useAuthStore } from '../stores/useAuthStore.ts'
import { useChatInboxStore } from '../stores/useChatInboxStore.ts'
import { useComplaintBadgeStore } from '../stores/useComplaintBadgeStore.ts'
import { useJobsBadgeStore } from '../stores/useJobsBadgeStore.ts'
import { useNotificationStore } from '../stores/useNotificationStore.ts'
import { useProfileStore } from '../stores/useProfileStore.ts'
import { useTaskerSkillsBadgeStore } from '../stores/useTaskerSkillsBadgeStore.ts'
import { useToastStore } from '../stores/useToastStore.ts'
import { useAutoReveal } from '../hooks/useAutoReveal.ts'
import { AccountMenu } from './AccountMenu.tsx'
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

const CHAT_NAV: NavItem[] = [
  { value: 'chat', label: 'Tin nhắn', icon: 'message-square', to: '/tin-nhan' },
]
// Khieu nai (them 2026-11-01): dung chung cho ca Poster va Tasker, nam giua Tin nhan va Ho so -
// xem docs/complaint_design_extract/design_handoff_khieu_nai/README.md phan "Screens / Views".
const COMPLAINTS_NAV: NavItem[] = [
  { value: 'complaints', label: 'Khiếu nại', icon: 'gavel', to: '/khieu-nai' },
]
const PROFILE_NAV: NavItem[] = [
  { value: 'profile', label: 'Hồ sơ', icon: 'user-round', to: '/ho-so' },
]
const REST_NAV: NavItem[] = [...CHAT_NAV, ...COMPLAINTS_NAV, ...PROFILE_NAV]

// Xac thuc danh tinh (KYC, UC05, KycPage.tsx "/xac-thuc-danh-tinh") va Ky nang + chung chi
// (UC04, TaskerSkillsPage.tsx "/ho-so-nang-luc") VAN la hai trang/route rieng, nhung KHONG con
// la tab nav (2026-11-04, yeu cau nguoi dung): 8 tab cua Tasker tran hang nav, phai bam mui ten
// moi thay het. Ca hai la viec lam 1 lan/thinh thoang, nen vao tu trang Ho so (ProfilePage.tsx)
// giong mobile (ProfileScreen.tsx) - 2 trang nay truyen navValue="profile" de tab Ho so sang.
// Con viec phai lam (KYC hoac ky nang) thi tab Ho so co cham canh bao (xem
// profileNeedsActionReason ben duoi) de khong bo sot buoc bat buoc. "jobs" gop chung value voi POSTER_ONLY_NAV (cung tro ve
// "/viec-cua-toi", JobsPage.tsx tu re nhanh theo activeRole) de active-tab hoat dong dung ca
// 2 vai tro. "feed" (UC10, TaskerFeedPage.tsx) la man rieng cua Tasker, Poster khong co.
// "earnings" (UC12/UC13, Checkpoint 10) thay vi tri nut "Xem ví"/"Mở ví" truoc day luon bi khoa
// (disabled, title="Ví chưa khả dụng") o TaskerJobsPage.tsx/PostAssignmentFlow.tsx - rut tien tu
// do da bi thay bang he thong tu dong chi tra (Checkpoint 8/9), nen khong con "vi" nao de Tasker
// tu mo/rut nua, chi con so theo doi thu nhap (ThuNhapPage.tsx).
const TASKER_JOBS_NAV: NavItem[] = [
  { value: 'feed', label: 'Tìm việc', icon: 'search', to: '/tim-viec' },
  { value: 'jobs', label: 'Việc của tôi', icon: 'clipboard-list', to: '/viec-cua-toi' },
  { value: 'earnings', label: 'Thu nhập', icon: 'hand-coins', to: '/thu-nhap' },
]

// Trang thai KYC Tasker con viec phai lam (chua nop / bi tu choi / da huy) - VERIFYING khong
// tinh vi dang cho Admin duyet, Tasker khong lam gi them duoc, cham do chi gay phien.
const KYC_NEEDS_ACTION = new Set<KycStatus>(['NOT_SUBMITTED', 'REJECTED', 'CANCELLED'])
const KYC_PUSH_TYPES = new Set(['KYC_APPROVED', 'KYC_REJECTED'])
const SKILL_PUSH_TYPES = new Set(['CERTIFICATION_APPROVED', 'CERTIFICATION_REJECTED'])

/**
 * Ly do hien cham "!" tren tab Ho so cua Tasker, null neu khong co gi phai lam (2026-11-04).
 * KYC uu tien truoc: chua xac minh thi khoi ky nang cung chua mo (TaskerSkillsPage.tsx chan
 * khi chua tung nop KYC), nhac ky nang luc do chi gay roi. Ky nang chi tinh khi Tasker tu lam
 * duoc gi: co chung chi bi tu choi (nop lai), hoac khong co nhom nao VERIFIED/PENDING (chua
 * khai bao, hoac tat ca da huy/bi tu choi) - dang PENDING thi chi con cho Admin, khong nhac.
 */
function profileNeedsActionReason(kycStatus: KycStatus | undefined, skills: TaskerSkillResponse[] | null): string | null {
  if (kycStatus && KYC_NEEDS_ACTION.has(kycStatus)) {
    return kycStatus === 'REJECTED' ? 'Hồ sơ xác minh danh tính bị từ chối, cần nộp lại' : 'Bạn chưa xác minh danh tính'
  }
  if (!kycStatus || !skills) return null
  if (skills.some((skill) => skill.verificationStatus === 'REJECTED')) return 'Có chứng chỉ bị từ chối, cần nộp lại'
  if (!skills.some((skill) => skill.verificationStatus === 'VERIFIED' || skill.verificationStatus === 'PENDING')) {
    return 'Bạn chưa khai báo kỹ năng nào để nhận việc'
  }
  return null
}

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
   * An toan bo thanh tren (logo, nav, page header) va khung max-w-container - `children` tu lo
   * bo cuc chiem tron khung nhin (vd che do chat toan man hinh o InboxPage.tsx, 2026-11-09 thay
   * cho nut chevron thu gon truoc day). Van giu nguyen WebSocket/badge cua AppShell. Mac dinh
   * false: hanh vi y het truoc day cho moi man khac.
   */
  bare?: boolean
  /**
   * Thay toan bo noi dung mac dinh (h1 title + subtitle + actions) trong thanh header trang
   * bang noi dung tuy bien - van dung chung khung <header> nen trang full-bleed + border-bottom
   * co san (vd TaskDetailPage.tsx: breadcrumb + tieu de + tag + nut + lifecycle), tranh tao
   * them 1 Card rieng trong `children` se bi gian cach/bo goc boi khung max-w-container py-8
   * cua `children` (2026-10-06, yeu cau nguoi dung: nen trang phai full-bleed, khong ho phia
   * tren). title/subtitle/actions bi bo qua khi prop nay duoc truyen.
   */
  headerContent?: ReactNode
  /**
   * Bat hieu ung xuat hien khi cuon cho cac section cua `children` (useAutoReveal.ts, bat buoc
   * theo 20-design-system.md). Mac dinh true; tat (false) o man ma noi dung la du lieu dang cho
   * hoac tin nhan (vd InboxPage.tsx) - DS quy dinh noi do noi dung phai hien ngay.
   */
  reveal?: boolean
}

/**
 * Khung ung dung dung chung cho man hinh sau dang nhap: thanh tren teal dam (logo, doi
 * vai tro, thong bao, tai khoan) + hang nav + page header + noi dung. Viet lai bang
 * component that cua @ds (khong import thang duoc @ds/ui_kits/shared/WebShell.jsx - file do
 * chi la tham khao bo cuc cho ban demo standalone, dung bien global window.*, khong phai
 * module ES that). Xem 20-design-system.md "Khung bo cuc chuan".
 */
export function AppShell({ navValue, title, subtitle, actions, children, bare, headerContent, reveal = true }: AppShellProps) {
  const navigate = useNavigate()
  const contentRef = useAutoReveal<HTMLDivElement>(reveal && !bare)
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const roleSwitcherValue = activeRole === 'tasker' ? 'tasker' : 'poster'
  const nav = activeRole === 'tasker'
    ? [...OVERVIEW_NAV, ...TASKER_JOBS_NAV, ...CHAT_NAV, ...COMPLAINTS_NAV, ...PROFILE_NAV]
    : [...OVERVIEW_NAV, ...POSTER_ONLY_NAV, ...REST_NAV]

  const profile = useProfileStore((state) => state.profile)
  const unreadNotificationCount = useNotificationStore((state) => state.unreadCount)
  const lastNotificationPush = useNotificationStore((state) => state.lastPush)
  const chatUnreadCount = useChatInboxStore((state) => state.unreadCount)
  const jobsNeedsActionCount = useJobsBadgeStore((state) => state.needsActionCount)
  const openComplaintsCount = useComplaintBadgeStore((state) => state.openCount)

  // AppShell duoc moi trang tu dung lai (khong phai layout route ben ngoai <Routes>), nen
  // remount moi lan chuyen trang - chi goi GET /users/me MOT LAN cho ca phien nho vao guard
  // "if (profile)" (store la singleton, song qua cac lan remount). Loi (vd chua co ho so,
  // USR-404-PROFILE_NOT_FOUND) bo qua trong im lang - avatar rieng ve "Tai khoan" mac dinh.
  useEffect(() => {
    if (profile) return
    getMyProfile().then((response) => useProfileStore.getState().setProfile(response)).catch(() => {})
  }, [profile])

  // Admin vua duyet/tu choi KYC (push WebSocket) - doc lai ho so de cham canh bao tren tab Ho so
  // cap nhat ngay, vi store chi tai GET /users/me 1 lan moi phien (guard "if (profile)" o tren).
  useEffect(() => {
    if (!lastNotificationPush || !KYC_PUSH_TYPES.has(lastNotificationPush.type)) return
    getMyProfile().then((response) => useProfileStore.getState().setProfile(response)).catch(() => {})
  }, [lastNotificationPush])

  // Ky nang cho cham "!" tren tab Ho so - doc lai moi lan mount (chuyen trang, giong badge "Viec
  // cua toi") va moi lan Admin duyet/tu choi chung chi (push CERTIFICATION_*). Chi Tasker.
  const taskerSkills = useTaskerSkillsBadgeStore((state) => state.skills)
  useEffect(() => {
    if (activeRole !== 'tasker') return
    getMySkills().then((skills) => useTaskerSkillsBadgeStore.getState().setSkills(skills)).catch(() => {})
  }, [activeRole])
  useEffect(() => {
    if (activeRole !== 'tasker' || !lastNotificationPush || !SKILL_PUSH_TYPES.has(lastNotificationPush.type)) return
    getMySkills().then((skills) => useTaskerSkillsBadgeStore.getState().setSkills(skills)).catch(() => {})
  }, [activeRole, lastNotificationPush])
  const profileNeedsAction = activeRole === 'tasker' ? profileNeedsActionReason(profile?.kycStatus, taskerSkills) : null

  // Ket noi WebSocket DUY NHAT cho ca 2 badge (chuong UC17 + so Tin nhan chua doc) - song suot
  // phien vi AppShell luon duoc mount sau dang nhap, xem Javadoc useAppShellSocket.ts. Doc lai
  // ca 2 so 1 lan moi lan AppShell remount (chuyen trang) de badge khong bi lech neu bo lo ban
  // tin WebSocket luc mang chap chon - gia re (1-2 GET dem), khong can guard "if (profile)" nhu
  // avatar.
  useAppShellSocket()
  useEffect(() => {
    const refreshUnreadCounts = () => {
      getUnreadNotificationCount().then((count) => useNotificationStore.getState().setUnreadCount(count)).catch(() => {})
      getInbox('ALL')
        .then((items) => items.reduce((sum, item) => sum + item.unreadCount, 0))
        .then((total) => useChatInboxStore.getState().setUnreadCount(total))
        .catch(() => {})
    }
    refreshUnreadCounts()
    // Tab trinh duyet hien lai (vd vua doc thong bao/tin nhan tren app mobile) - markRead cua ca
    // Notification lan Chat deu khong publish qua WebSocket nen phai doc lai ca 2 so tu server,
    // giong useNotificationSocket.ts (mobile) doc lai khi app quay lai tu nen.
    const handleVisibilityChange = () => { if (document.visibilityState === 'visible') refreshUnreadCounts() }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  // Badge "Cần bạn xử lý" cho muc nav "Viec cua toi" (xem useJobsBadgeStore.ts) - khong co kenh
  // WebSocket rieng (chi "Tin nhan" va chuong thong bao moi co), nen doc lai moi lan AppShell
  // mount (chuyen trang, giong 2 fetch tren) VA moi lan co thong bao moi day ve qua WebSocket
  // (lastNotificationPush, vd TASK_APPLICATION_CREATED/TASK_ASSIGNED/BOOKING_REPORTED_COMPLETED)
  // de badge cap nhat gan nhu realtime ma khong can them ha tang WebSocket moi - dung lai dung
  // mot nguon logic voi trang chi tiet (features/tasks/needsAction.ts).
  useEffect(() => {
    const refreshJobsBadge = () => {
      if (activeRole === 'tasker') {
        // Nghia vu phi nen tang (luong tra tien mat) cung tinh vao "Cần bạn xử lý" - loi API nay khong lam mat badge cac ly do khac.
        Promise.all([getMyApplications(), getMyPlatformFeeObligations().catch(() => [])])
          .then(([applications, obligations]) => useJobsBadgeStore.getState().setNeedsActionCount(taskerNeedsActionCount(applications, obligations)))
          .catch(() => {})
      } else {
        getMyTasks()
          .then((tasks) => useJobsBadgeStore.getState().setNeedsActionCount(tasks.filter(posterNeedsAction).length))
          .catch(() => {})
      }
    }
    refreshJobsBadge()
    // Tab trinh duyet hien lai (vd vua xu ly viec tren app mobile) - doc lai de badge khong giu
    // so cu, giong useJobsBadgeSync.ts (mobile) doc lai khi app quay lai tu nen.
    const handleVisibilityChange = () => { if (document.visibilityState === 'visible') refreshJobsBadge() }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [activeRole, lastNotificationPush])

  // Badge "Khieu nai" dang mo (NEGOTIATING/ARBITRATION) - khong co kenh WebSocket rieng, doc lai
  // theo cung nhip voi badge "Viec cua toi" o tren (mount/doi role/co thong bao moi).
  useEffect(() => {
    const loadComplaints = activeRole === 'tasker' ? listComplaintsAsTasker : listComplaintsAsPoster
    loadComplaints()
      .then((complaints) => complaints.filter((c) => c.status === 'NEGOTIATING' || c.status === 'ARBITRATION').length)
      .then((count) => useComplaintBadgeStore.getState().setOpenCount(count))
      .catch(() => {})
  }, [activeRole, lastNotificationPush])

  // Flyout thong bao mo canh chuong (xem NotificationPanel.tsx) thay vi dieu huong thang sang
  // /thong-bao nhu truoc - notifRef bao ca nut chuong lan flyout de phan biet "bam ra ngoai" (dong
  // lai) voi "bam lai vao chuong" (chinh nut chuong tu toggle, khong de handler ngoai dong roi mo
  // lai ngay trong cung 1 lan bam).
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!notifOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) setNotifOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotifOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [notifOpen])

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
    useTaskerSkillsBadgeStore.getState().setSkills(null)
    // Bao cac tab khac cung trinh duyet biet vua dang xuat - xem authBroadcast.ts.
    broadcastLogout()
    useToastStore.getState().pushToast('success', 'Đã đăng xuất.')
    navigate('/dang-nhap', { replace: true })
  }

  if (bare) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--bg-app)' }}>
        {children}
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-app)' }}>
      {(
      <>
      <div style={{ background: 'var(--teal-900)' }}>
        <div className="tc-topbar-row max-w-container mx-auto flex flex-wrap items-center gap-4 px-4 md:px-8">
          <Link to="/tong-quan" className="tc-logo-link">
            <img src={logoInverse} alt="TaskConnect" className="tc-hide-sm" style={{ height: 80 }} />
            <img src={logoMarkInverse} alt="TaskConnect" className="tc-show-sm" style={{ height: 48 }} />
          </Link>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <RoleSwitcher value={roleSwitcherValue} onChange={setActiveRole} compact />
            <span ref={notifRef} className="relative inline-flex">
              <Tooltip label="Thông báo">
                <IconButton
                  icon="bell"
                  label="Thông báo"
                  size="sm"
                  style={{ color: 'var(--on-deep)' }}
                  onClick={() => setNotifOpen((open) => !open)}
                />
              </Tooltip>
              {unreadNotificationCount > 0 && (
                <Badge
                  tone="warning"
                  solid
                  style={{
                    position: 'absolute', top: -4, right: -4, padding: '0 5px',
                    minWidth: 16, height: 16, fontSize: 10, justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </Badge>
              )}
              {notifOpen && <NotificationPanel onClose={() => setNotifOpen(false)} />}
            </span>
            {/* Avatar mo menu tai khoan (Ho so / Cai dat / Dang xuat) - thay cho nut Dang xuat dung rieng (2026-11-09). */}
            <AccountMenu
              name={profile?.fullName || 'Tài khoản'}
              email={profile?.email ?? null}
              avatarUrl={profile?.avatarUrl ?? null}
              roleLabel={activeRole === 'tasker' ? 'Đang ở chế độ Nhận việc' : activeRole === 'admin' ? 'Quản trị viên' : 'Đang ở chế độ Đăng việc'}
              onLogout={() => void handleLogout()}
            />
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
                // Nen/mau chu cua tab KHONG active de cho class .tc-nav-link (index.css) lo, vi inline style
                // luon thang :hover - dat o day thi tab thuong se khong co phan hoi hover nao.
                const style = {
                  display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', minHeight: 44, padding: '0 var(--sp-4)',
                  borderRadius: 'var(--r-md)', border: `var(--bw) solid ${active ? 'var(--teal-600)' : 'transparent'}`,
                  ...(active ? { background: 'var(--teal-800)', color: 'var(--on-deep)' } : {}),
                  fontSize: 'var(--fs-body)', fontWeight: active ? 'var(--fw-bold)' : 'var(--fw-medium)',
                  whiteSpace: 'nowrap' as const, flex: '0 0 auto',
                  opacity: item.to ? 1 : 0.5,
                  cursor: item.to ? 'pointer' : 'default',
                }

                if (!item.to) {
                  return (
                    <span key={item.value} style={{ ...style, color: 'var(--on-deep-muted)' }} title="Sắp ra mắt">
                      <Icon name={item.icon} size={17} />{item.label}
                    </span>
                  )
                }

                return (
                  <Link key={item.value} to={item.to} style={style} className={active ? undefined : 'tc-nav-link'}>
                    <Icon name={item.icon} size={17} />{item.label}
                    {item.value === 'chat' && chatUnreadCount > 0 && (
                      <Badge
                        tone="warning"
                        solid
                        style={{ padding: '0 6px', minWidth: 18, height: 18, fontSize: 11, justifyContent: 'center' }}
                      >
                        {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                      </Badge>
                    )}
                    {item.value === 'jobs' && jobsNeedsActionCount > 0 && (
                      <Badge
                        tone="warning"
                        solid
                        style={{ padding: '0 6px', minWidth: 18, height: 18, fontSize: 11, justifyContent: 'center' }}
                      >
                        {jobsNeedsActionCount > 99 ? '99+' : jobsNeedsActionCount}
                      </Badge>
                    )}
                    {item.value === 'complaints' && openComplaintsCount > 0 && (
                      <Badge
                        tone="warning"
                        solid
                        style={{ padding: '0 6px', minWidth: 18, height: 18, fontSize: 11, justifyContent: 'center' }}
                      >
                        {openComplaintsCount > 99 ? '99+' : openComplaintsCount}
                      </Badge>
                    )}
                    {item.value === 'profile' && profileNeedsAction && (
                      <Badge
                        tone="warning"
                        solid
                        title={profileNeedsAction}
                        aria-label={profileNeedsAction}
                        style={{ padding: 0, minWidth: 18, height: 18, fontSize: 11, justifyContent: 'center' }}
                      >
                        !
                      </Badge>
                    )}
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

      <div
        ref={contentRef}
        className="max-w-container mx-auto w-full px-4 md:px-8 py-8"
        style={{ boxSizing: 'border-box' }}
      >
        {children}
      </div>
    </div>
  )
}

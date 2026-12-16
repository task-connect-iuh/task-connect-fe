import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { Field } from '@ds/components/forms/Field'
import { Textarea } from '@ds/components/forms/Textarea'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { TrustScore } from '@ds/components/marketplace/TrustScore'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../../../components/AppShell.tsx'
import { PosterIntroCard } from '../../../features/profile/PosterIntroCard.tsx'
import { PublicProfileView, TaskerStatBadges } from '../../../features/profile/PublicProfileView.tsx'
import { TaskerCapabilityCard } from '../../../features/profile/TaskerCapabilityCard.tsx'
import { TaskerWorkStatusCard } from '../../../features/tasker/TaskerWorkStatusCard.tsx'
import { buildCompleteness, completenessPercent } from '../../../features/profile/profileCompleteness.ts'
import type { CompletenessItem } from '../../../features/profile/profileCompleteness.ts'
import {
  getMyAvailabilitySlots,
  getMyLatestKyc,
  getMyProfile,
  getMySkills,
  getMyProfileViews,
  getPublicProfile,
  listServiceCategories,
  updateMyProfile,
} from '../../../api/users.ts'
import type {
  AvailabilitySlotResponse,
  KycStatus,
  KycStatusResponse,
  ProfileResponse,
  ProfileViewStats,
  PublicProfileResponse,
  ServiceCategoryResponse,
  TaskerSkillResponse,
} from '../../../api/users.ts'
import { getMyPerformance, getMyPosterPerformance, getMyReputation } from '../../../api/reviews.ts'
import { getMyActivityStats } from '../../../api/tasks.ts'
import type { ApplicationActivityStats } from '../../../api/tasks.ts'
import type { MyReputationResponse, PosterPerformance, ReputationView, TaskerPerformance } from '../../../api/reviews.ts'
import { ApiError } from '../../../api/client.ts'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { useProfileStore } from '../../../stores/useProfileStore.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { LOCATION_TYPE_OPTIONS } from '../../../utils/locationType.ts'

// Nhan/tone trang thai KYC - trung voi trang Admin nhung 2 app tach repo nen khong import chung duoc.
const KYC_STATUS_LABEL: Record<KycStatus, string> = {
  NOT_SUBMITTED: 'Chưa xác thực danh tính',
  VERIFYING: 'Đang chờ xác thực',
  VERIFIED: 'Đã xác thực danh tính',
  REJECTED: 'Xác thực bị từ chối',
  CANCELLED: 'Đã huỷ xác thực',
}
const KYC_STATUS_ICON: Record<KycStatus, string> = {
  NOT_SUBMITTED: 'shield-question',
  VERIFYING: 'shield-question',
  VERIFIED: 'badge-check',
  REJECTED: 'shield-x',
  CANCELLED: 'shield-question',
}
const KYC_ALERT_TONE: Record<KycStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  NOT_SUBMITTED: 'info',
  VERIFYING: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'info',
}
// Khop KYC_ACTION_LABEL o mobile ProfileScreen.tsx - loi vao chinh cua trang xac thuc.
const KYC_ACTION_LABEL: Record<KycStatus, string> = {
  NOT_SUBMITTED: 'Xác thực ngay',
  VERIFYING: 'Xem hồ sơ',
  VERIFIED: 'Xem thông tin',
  REJECTED: 'Nộp lại',
  CANCELLED: 'Xác thực ngay',
}

const BIO_MAX = 1000

// Vien tam thoi danh dau truong con thieu khi bam "Bo sung" - token --warning (amber-500, khac --money).
const HIGHLIGHT_STYLE: CSSProperties = {
  outline: '3px solid var(--warning)',
  outlineOffset: 'var(--sp-1)',
  borderRadius: 'var(--r-md)',
  transition: 'outline-color var(--dur-slow) var(--ease-out)',
}

/** Mo ta ngan khoi KYC: kycStatus (ProfileResponse) quyet dinh trang thai, kycDetail cho ngay duyet/ly do tu choi. */
function kycStatusDescription(status: KycStatus, detail: KycStatusResponse | null) {
  switch (status) {
    case 'VERIFIED':
      return detail?.reviewedAt ? `Danh tính đã được duyệt ngày ${formatDate(detail.reviewedAt)}.` : 'Danh tính của bạn đã được duyệt.'
    case 'VERIFYING':
      return 'Hồ sơ đang được đối chiếu, thường trong 1–3 ngày làm việc.'
    case 'REJECTED':
      return detail?.rejectionReason ? `Hồ sơ bị từ chối: ${detail.rejectionReason}` : 'Hồ sơ xác thực bị từ chối, nộp lại để tiếp tục.'
    case 'CANCELLED':
      return 'Bạn đã huỷ hồ sơ xác thực gần nhất, nộp lại khi cần.'
    case 'NOT_SUBMITTED':
    default:
      return 'Bạn chưa nộp xác thực danh tính (KYC).'
  }
}

/** Diem uy tin 1 vai: TrustScore khi da co danh gia, nguoc lai dong chu "Chua co danh gia". */
function ReputationLine({ view, size }: { view: ReputationView | undefined, size?: 'md' | 'lg' }) {
  if (!view || view.averageScore == null || view.reviewCount === 0) {
    return <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có đánh giá</span>
  }
  return <TrustScore score={Math.round(view.averageScore * 10) / 10} reviews={view.reviewCount} size={size} />
}

/**
 * Ho so cua toi - UC03 (thiet ke lai 2026-11-09 theo bo giao dien "Ho so"): 2 tab "Ho so cua toi" / "Nguoi dang viec
 * (hoac nhan viec) thay gi" + cot phai (KYC, muc do hoan thien, uy tin, loi tat). Trang nay CHI con noi dung cong khai
 * theo vai tro: gioi thieu ban than, nang luc & lich lam viec (Tasker), gioi thieu ngan (Poster). Anh dai dien, ho ten,
 * so dien thoai, dia chi gio sua o Cai dat -> Thong tin ca nhan (SettingsPage.tsx, mo tu menu avatar) - nut "Sua thong
 * tin" dua sang do. Email/mat khau/2 lop/thiet bi o Cai dat -> Tai khoan & bao mat.
 *
 * Khoi rieng gate theo activeRole dang chon (RoleSwitcher), khong theo danh sach role cua tai khoan - hau het tai
 * khoan co ca Poster+Tasker. activeRole 'admin': chi con the gioi thieu + cot phai chung.
 */
export function ProfilePage() {
  const navigate = useNavigate()
  const accountId = useAuthStore((state) => state.session?.account.id)
  const activeRole = useAuthStore((state) => state.activeRole)
  const isTasker = activeRole === 'tasker'
  const isPoster = activeRole === 'poster'

  // Mo thang tab "... thay gi" khi den tu nut "Xem ho so cong khai" cua the Uy tin o Tong quan (location.state.tab).
  const location = useLocation()
  const [tab, setTab] = useState<'mine' | 'public'>(() => ((location.state as { tab?: string } | null)?.tab === 'public' ? 'public' : 'mine'))
  const [loading, setLoading] = useState(true)
  const [isNewProfile, setIsNewProfile] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [profile, setProfile] = useState<ProfileResponse | null>(null)

  const [bio, setBio] = useState('')
  const [bioBusy, setBioBusy] = useState(false)
  const [bioError, setBioError] = useState('')

  const [categories, setCategories] = useState<ServiceCategoryResponse[]>([])
  const [skills, setSkills] = useState<TaskerSkillResponse[]>([])
  const [skillsLoading, setSkillsLoading] = useState(false)
  const [skillsError, setSkillsError] = useState('')
  const [slots, setSlots] = useState<AvailabilitySlotResponse[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [kycDetail, setKycDetail] = useState<KycStatusResponse | null>(null)
  const [reputation, setReputation] = useState<MyReputationResponse | null>(null)

  const [publicProfile, setPublicProfile] = useState<PublicProfileResponse | null>(null)
  const [publicError, setPublicError] = useState('')
  // So viec hoan tat / % hoan tat / % dung gio cho the Tasker o tab "Nguoi khac thay gi" (chi tai o vai Tasker).
  const [performance, setPerformance] = useState<TaskerPerformance | undefined>(undefined)
  // So viec hoan tat khi lam Poster cho the Poster o tab hoso cong khai (chi tai o vai Poster).
  const [posterPerformance, setPosterPerformance] = useState<PosterPerformance | undefined>(undefined)
  // Khoi "Hieu qua ho so" o cot phai: luot xem 30 ngay + chi so ung tuyen; undefined = dang tai/loi (hien "—").
  const [profileViews, setProfileViews] = useState<ProfileViewStats | undefined>(undefined)
  const [activityStats, setActivityStats] = useState<ApplicationActivityStats | undefined>(undefined)

  const [highlightedId, setHighlightedId] = useState<string | null>(null)

  /** Cap nhat ho so dang hien + dong bo store dung chung (avatar/ten tren thanh tren). */
  const applyProfile = (next: ProfileResponse) => {
    setProfile(next)
    useProfileStore.getState().setProfile(next)
  }

  useEffect(() => {
    let cancelled = false
    getMyProfile()
      .then((response) => {
        if (cancelled) return
        // apiFetch() co the tra ve undefined (BE phan hoi 204/data rong) - truoc day goi thang
        // applyProfile(undefined) se throw ngay trong .then(), bi .catch() ben duoi bat nham
        // thanh "loi mang" chung chung (2026-12-01). Coi nhu chua co ho so, giong 404.
        if (!response) { setIsNewProfile(true); return }
        applyProfile(response)
        setBio(response.bio ?? '')
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.code === 'USR-404-PROFILE_NOT_FOUND') setIsNewProfile(true)
        else setLoadError(error instanceof ApiError ? error.message : 'Không tải được hồ sơ. Kiểm tra mạng rồi thử lại.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    listServiceCategories().then((list) => { if (!cancelled) setCategories(list ?? []) }).catch(() => {})
    getMyReputation().then((r) => { if (!cancelled) setReputation(r) }).catch(() => {})
    getMyProfileViews().then((v) => { if (!cancelled) setProfileViews(v) }).catch(() => {})
    getMyActivityStats().then((s) => { if (!cancelled) setActivityStats(s) }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  // Ky nang + lich + chi tiet KYC chi khi dang xem o vai Tasker.
  useEffect(() => {
    if (!isTasker) return
    let cancelled = false
    setSkillsLoading(true)
    setSkillsError('')
    getMySkills()
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co ky nang nao), khong
      // phai mang rong; neu khong guard, skills.some() o profileCompleteness.ts se crash trang (2026-12-01).
      .then((list) => { if (!cancelled) setSkills(list ?? []) })
      .catch((error) => { if (!cancelled) setSkillsError(error instanceof ApiError ? error.message : 'Không tải được kỹ năng đã xác minh.') })
      .finally(() => { if (!cancelled) setSkillsLoading(false) })
    setSlotsLoading(true)
    getMyAvailabilitySlots()
      .then((list) => { if (!cancelled) setSlots(list ?? []) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setSlotsLoading(false) })
    // 404 USR-404-KYC_NOT_FOUND (chua tung nop) la binh thuong - kycStatus da du biet NOT_SUBMITTED.
    getMyLatestKyc().then((detail) => { if (!cancelled) setKycDetail(detail) }).catch(() => {})
    return () => { cancelled = true }
  }, [isTasker])

  // Tab "Nguoi khac thay gi": tai lai moi lan mo tab de phan anh thay doi vua luu.
  useEffect(() => {
    if (tab !== 'public' || !accountId) return
    let cancelled = false
    setPublicError('')
    getPublicProfile(accountId)
      .then((response) => { if (!cancelled) setPublicProfile(response) })
      .catch((error) => { if (!cancelled) setPublicError(error instanceof ApiError ? error.message : 'Không tải được hồ sơ công khai.') })
    return () => { cancelled = true }
  }, [tab, accountId])

  // % hoan tat / % dung gio / so viec hoan tat: dung o header "Ho so cua toi" lan the cong khai, nen tai o moi tab (vai Tasker); loi thi bo qua.
  useEffect(() => {
    let cancelled = false
    if (isTasker) getMyPerformance().then((p) => { if (!cancelled) setPerformance(p) }).catch(() => {})
    else if (isPoster) getMyPosterPerformance().then((p) => { if (!cancelled) setPosterPerformance(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [isTasker, isPoster, tab])

  // Cuon toi truong dang highlight (sau khi DOM commit) roi tu tat sau vai giay.
  useEffect(() => {
    if (!highlightedId) return
    document.getElementById(highlightedId)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const timer = window.setTimeout(() => setHighlightedId(null), 2500)
    return () => window.clearTimeout(timer)
  }, [highlightedId])

  const highlightStyle = (id: string) => (highlightedId === id ? HIGHLIGHT_STYLE : undefined)

  /** Luu gioi thieu ban than - gui ca chuoi rong de xoa (BE coi "" la gia tri moi, null moi la khong doi). */
  const handleSaveBio = async () => {
    setBioError('')
    setBioBusy(true)
    try {
      const updated = await updateMyProfile({ bio: bio.trim() })
      applyProfile(updated)
      setBio(updated.bio ?? '')
      useToastStore.getState().pushToast('success', 'Đã lưu giới thiệu bản thân.')
    } catch (error) {
      setBioError(error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBioBusy(false)
    }
  }

  /** Bam "Bo sung" o 1 muc con thieu: sang Cai dat / trang khac, hoac highlight truong ngay tren trang nay. */
  const handleCompletenessAction = (item: CompletenessItem) => {
    const action = item.action
    if (action.kind === 'settings') navigate('/cai-dat', { state: action.focusField ? { focusField: action.focusField } : undefined })
    else if (action.kind === 'route') navigate(action.to)
    else {
      setTab('mine')
      setHighlightedId(action.fieldId)
    }
  }

  const completeness = buildCompleteness({ role: activeRole, profile, bio, skills, slots })
  const missing = completeness.filter((item) => !item.done)
  const percent = completenessPercent(completeness)
  const roleReputation = isTasker ? reputation?.asTasker : reputation?.asPoster
  const kycStatus = profile?.kycStatus ?? null
  const viewerLabel = isTasker ? 'Người đăng việc' : 'Người nhận việc'
  const bioDirty = bio.trim() !== (profile?.bio ?? '').trim()
  const locationTypeLabel = LOCATION_TYPE_OPTIONS.find((o) => o.value === profile?.locationType)?.label
  const completedCount = isTasker ? performance?.completedCount : posterPerformance?.completedCount

  return (
    <AppShell
      navValue="profile"
      title="Hồ sơ của tôi"
      subtitle={isTasker ? 'Những gì người đăng việc thấy khi bạn ứng tuyển' : 'Những gì người nhận việc thấy trước khi ứng tuyển việc của bạn'}
      actions={<Button variant="secondary" icon="settings" onClick={() => navigate('/cai-dat')}>Cài đặt tài khoản</Button>}
    >
      {loading
        ? null
        : (
            <div className="tc-cols-rail" style={{ '--tc-rail': '360px', gap: 'var(--sp-6)', alignItems: 'start' } as CSSProperties}>
              <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
                <Tabs
                  value={tab}
                  onChange={(value) => setTab(value as 'mine' | 'public')}
                  tabs={[
                    { value: 'mine', label: 'Hồ sơ của tôi' },
                    { value: 'public', label: `${viewerLabel} thấy gì` },
                  ]}
                />

                {loadError && <Alert tone="danger" title="Không tải được hồ sơ">{loadError}</Alert>}
                {isNewProfile && (
                  <Alert
                    tone="info"
                    title="Bạn chưa có hồ sơ"
                    action={<Button size="sm" variant="secondary" icon="arrow-right" onClick={() => navigate('/cai-dat')}>Mở Cài đặt</Button>}
                  >
                    Điền họ tên và địa chỉ ở Cài đặt → Thông tin cá nhân để tạo hồ sơ, sau đó quay lại đây hoàn thiện phần giới thiệu.
                  </Alert>
                )}

                {tab === 'mine' && (
                  <>
                    <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
                      <div className="flex items-center flex-wrap" style={{ gap: 'var(--sp-5)' }}>
                        <Avatar name={profile?.fullName || 'Tài khoản'} src={profile?.avatarUrl ?? undefined} size={80} verified={isTasker && kycStatus === 'VERIFIED'} />
                        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                          <strong style={{ fontSize: 'var(--fs-h2)', display: 'block' }}>{profile?.fullName || 'Chưa đặt tên'}</strong>
                          <div className="flex items-center gap-4 flex-wrap" style={{ margin: '6px 0 10px' }}>
                            <ReputationLine view={roleReputation} size="lg" />
                          </div>
                          <div className="flex gap-2 flex-wrap">
                            {isTasker && <TaskerStatBadges identityVerified={kycStatus === 'VERIFIED'} performance={performance} />}
                            {isPoster && (profile?.jobCategoryIds?.length ?? 0) > 0 && <Badge tone="neutral" icon="clipboard-list">{profile?.jobCategoryIds?.length} nhóm việc thường thuê</Badge>}
                            {isPoster && locationTypeLabel && <Badge tone="neutral" icon="home">{locationTypeLabel}</Badge>}
                          </div>
                        </div>
                        <Button variant="secondary" icon="pencil" onClick={() => navigate('/cai-dat')}>Sửa thông tin</Button>
                      </div>
                      {/* Thong tin lien he/dia chi CU THE cua chinh minh (rieng tu, chi minh thay) - the cong khai chi hien khu vuc. Moi muc 1 hang rieng. */}
                      <div>
                        <DataRow label="Email" value={profile?.email || '—'} style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)' }} />
                        <DataRow label="Số điện thoại" value={profile?.phone || '—'} numeric />
                        <DataRow label="Địa chỉ" value={profile?.addressText || profile?.operatingArea || '—'} style={{ borderBottom: 'none' }} />
                      </div>
                      {/* Gioi thieu ban than gop chung the voi thong tin (2026-11-12, dong bo mobile). */}
                      <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)' }} />
                      {bioError && <Alert tone="danger" title="Không lưu được">{bioError}</Alert>}
                      <Field
                        id="profile-field-bio"
                        label="Giới thiệu bản thân"
                        hint={`${bio.length}/${BIO_MAX} ký tự · ${isTasker
                          ? 'Người đăng việc đọc phần này đầu tiên khi so sánh các ứng viên.'
                          : 'Vài dòng về bạn giúp người nhận việc yên tâm hơn khi ứng tuyển.'}`}
                        style={highlightStyle('profile-field-bio')}
                      >
                        <Textarea
                          rows={4}
                          maxLength={BIO_MAX}
                          value={bio}
                          disabled={bioBusy || isNewProfile}
                          placeholder={isTasker ? 'Ví dụ: 6 năm sửa điện nước dân dụng, nhận việc khu Quận 3 – Quận 10, có đồ nghề đầy đủ…' : 'Ví dụ: Nhà có người già, mong thợ gọi trước khi tới…'}
                          onChange={(e) => setBio(e.target.value)}
                        />
                      </Field>
                      <div className="flex gap-3">
                        <Button icon="check" disabled={bioBusy || !bioDirty || isNewProfile} onClick={() => void handleSaveBio()}>
                          {bioBusy ? 'Đang lưu…' : 'Lưu giới thiệu'}
                        </Button>
                        {bioDirty && (
                          <Button variant="ghost" disabled={bioBusy} onClick={() => setBio(profile?.bio ?? '')}>Hoàn tác</Button>
                        )}
                      </div>
                    </Card>

                    {isTasker && profile && (
                      <TaskerCapabilityCard
                        profile={profile}
                        onProfileUpdated={applyProfile}
                        categories={categories}
                        skills={skills}
                        skillsLoading={skillsLoading}
                        skillsError={skillsError}
                        slots={slots}
                        setSlots={setSlots}
                        slotsLoading={slotsLoading}
                        highlightStyle={highlightStyle}
                      />
                    )}

                    {isPoster && profile && (
                      <PosterIntroCard
                        profile={profile}
                        onProfileUpdated={applyProfile}
                        categories={categories}
                        highlightStyle={highlightStyle}
                      />
                    )}
                  </>
                )}

                {tab === 'public' && (
                  <>
                    {publicError && <Alert tone="danger" title="Không tải được hồ sơ công khai">{publicError}</Alert>}
                    {publicProfile && (
                      <PublicProfileView
                        profile={publicProfile}
                        preview
                        role={isTasker ? 'tasker' : 'poster'}
                        reputation={roleReputation}
                        performance={performance}
                        posterPerformance={posterPerformance}
                      />
                    )}

                    <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
                      <div>
                        <h3>{missing.length > 0 ? 'Còn thiếu gì làm hồ sơ kém thuyết phục' : 'Hồ sơ đã đầy đủ'}</h3>
                        <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                          {missing.length > 0 ? 'Bổ sung các mục dưới đây để được tin tưởng và chọn nhiều hơn.' : 'Bạn đã hoàn thiện mọi mục quan trọng. Giữ thông tin luôn cập nhật nhé.'}
                        </p>
                      </div>
                      {missing.map((item) => (
                        <div key={item.key} className="flex gap-4 items-start flex-wrap" style={{ paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
                          <Icon name="circle-alert" size={18} style={{ color: 'var(--warning)', flex: '0 0 auto', marginTop: 2 }} />
                          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                            <strong style={{ fontSize: 'var(--fs-body)' }}>{item.label}</strong>
                            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', display: 'block', marginTop: 2 }}>{item.why}</span>
                          </div>
                          <Button size="sm" variant="secondary" style={{ marginLeft: 'auto' }} onClick={() => handleCompletenessAction(item)}>Bổ sung</Button>
                        </div>
                      ))}
                    </Card>

                    <div className="flex items-center gap-2" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)', border: 'var(--bw) solid var(--border-subtle)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                      <Icon name="eye-off" size={16} />Ẩn với {viewerLabel.toLowerCase()}: địa chỉ đầy đủ · toạ độ{isTasker ? ' · CCCD · ngày sinh · thu nhập' : ' · lịch sử thanh toán'}
                    </div>
                  </>
                )}
              </div>

              <div className="tc-sticky-rail flex flex-col gap-5">
                {isTasker && kycStatus && (
                  <Alert
                    tone={KYC_ALERT_TONE[kycStatus]}
                    icon={KYC_STATUS_ICON[kycStatus]}
                    title={KYC_STATUS_LABEL[kycStatus]}
                    style={{ border: 'var(--bw) solid var(--border)' }}
                    action={(
                      <Button variant="secondary" size="sm" icon="shield-check" onClick={() => navigate('/xac-thuc-danh-tinh')}>
                        {KYC_ACTION_LABEL[kycStatus]}
                      </Button>
                    )}
                  >
                    {kycStatusDescription(kycStatus, kycDetail)}
                  </Alert>
                )}

                <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="tc-label">Mức độ hoàn thiện hồ sơ</div>
                    <span className="tc-num" style={{ fontWeight: 'var(--fw-black)', color: percent === 100 ? 'var(--success)' : 'var(--text-title)' }}>{percent}%</span>
                  </div>
                  <div className="tc-progress" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
                  <div className="flex flex-col" style={{ marginTop: 'var(--sp-1)' }}>
                    {completeness.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className="tc-menu-item flex items-center gap-3"
                        disabled={item.done}
                        onClick={() => handleCompletenessAction(item)}
                        style={{ background: 'transparent', border: 0, padding: '6px var(--sp-2)', margin: '0 calc(var(--sp-2) * -1)', borderRadius: 'var(--r-sm)', textAlign: 'left', font: 'inherit', cursor: item.done ? 'default' : 'pointer' }}
                      >
                        <Icon name={item.done ? 'circle-check' : 'circle-dashed'} size={16} style={{ flex: '0 0 auto', color: item.done ? 'var(--success)' : 'var(--text-faint)' }} />
                        <span style={{ flex: 1, fontSize: 'var(--fs-sm)', color: item.done ? 'var(--text-muted)' : 'var(--text-body)' }}>{item.label}</span>
                        {!item.done && <Icon name="chevron-right" size={14} style={{ color: 'var(--text-faint)' }} />}
                      </button>
                    ))}
                  </div>
                </Card>

                <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                  <div className="tc-label">Số liệu</div>
                  <DataRow label="Lượt xem hồ sơ 30 ngày qua" value={profileViews ? profileViews.viewCount.toLocaleString('vi-VN') : '—'} numeric />
                  {isTasker && (
                    <DataRow label="Tỷ lệ nhận việc thành công" value={activityStats?.taskerSuccessRatePercent != null ? `${activityStats.taskerSuccessRatePercent}%` : '—'} numeric />
                  )}
                  {isPoster && (
                    <DataRow label="Ứng tuyển trung bình mỗi việc" value={activityStats?.posterAvgApplicationsPerTask != null ? activityStats.posterAvgApplicationsPerTask.toLocaleString('vi-VN') : '—'} numeric />
                  )}
                  {/* Dong bo o "Viec da hoan tat" ben mobile - so theo vai dang chon. */}
                  {(isTasker || isPoster) && (
                    <DataRow label="Việc đã hoàn tất" value={completedCount != null ? completedCount.toLocaleString('vi-VN') : '—'} numeric />
                  )}
                </Card>

                {/* Bo the "Loi tat" (2026-11-15, yeu cau nguoi dung) - cac lien ket da co o menu avatar va trong noi dung trang.
                    Trang thai nhan viec (Tasker) dat cuoi cot phai. */}
                {isTasker && profile && <TaskerWorkStatusCard profile={profile} onProfileUpdated={applyProfile} />}
              </div>
            </div>
          )}
    </AppShell>
  )
}

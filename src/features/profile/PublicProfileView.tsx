import type { ReactNode } from 'react'
import { Avatar } from '@ds/components/core/Avatar'
import { Badge } from '@ds/components/core/Badge'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { TrustScore } from '@ds/components/marketplace/TrustScore'
import type { PublicProfileResponse } from '../../api/users.ts'
import type { PosterPerformance, ReputationView, TaskerPerformance } from '../../api/reviews.ts'
import { summarizeAvailabilityLines } from '../../utils/availabilitySummary.ts'
import { LOCATION_TYPE_OPTIONS } from '../../utils/locationType.ts'
import { formatDate } from '../../utils/formatDate.ts'

interface PublicProfileViewProps {
  profile: PublicProfileResponse
  /** Vien brand khi dung o tab "Nguoi khac thay gi" cua chinh minh. */
  preview?: boolean
  /** Vai cua chu ho so ma nguoi xem dang thay: 'tasker' = Poster xem Tasker (giao dien moi), 'poster' = Tasker xem Poster. */
  role?: 'tasker' | 'poster'
  /** Diem uy tin cua chu ho so o vai dang xem (Tasker cho role 'tasker', Poster cho role 'poster'). */
  reputation?: ReputationView
  /** So viec hoan tat, % hoan tat, % dung gio - chi dung cho role 'tasker'; undefined khi dang tai. */
  performance?: TaskerPerformance
  /** So viec hoan tat khi lam Poster - chi dung cho role 'poster'; undefined khi dang tai. */
  posterPerformance?: PosterPerformance
}

/**
 * Noi dung ho so cong khai - render nhung gi GET /users/{accountId} tra ve (PublicProfileResponse) cung diem uy tin va
 * chi so hieu suat, de tab "Nguoi khac thay gi" o trang Ho so phan anh chinh xac cai nguoi khac thay. Giao dien KHAC
 * NHAU theo vai (2026-11-10): 'tasker' (Poster xem Tasker) la the nang luc day du; 'poster' (Tasker xem Poster) van
 * giu giao dien cu, se thiet ke rieng sau. Trang rieng /ho-so/:accountId da bo (2026-11-10) - tab nay la giao dien
 * ho so cong khai duy nhat.
 */
export function PublicProfileView({ profile, preview, role = 'poster', reputation, performance, posterPerformance }: PublicProfileViewProps) {
  const cardStyle = {
    display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)',
    ...(preview ? { borderColor: 'var(--brand)', borderWidth: 2 } : {}),
  } as const

  return (
    <Card padding="var(--sp-6)" style={cardStyle}>
      {role === 'tasker'
        ? <TaskerProfileBody profile={profile} reputation={reputation} performance={performance} />
        : <PosterProfileBody profile={profile} reputation={reputation} performance={posterPerformance} />}
    </Card>
  )
}

/** Mot dong "icon + chu" trong hang thong tin nhanh cua the Tasker. */
function MetaItem({ icon, children }: { icon: string, children: ReactNode }) {
  return <span className="inline-flex items-center gap-2"><Icon name={icon} size={16} />{children}</span>
}

/** Khoang gia cua 1 nhom dich vu, vd "150.000₫ – 300.000₫"; null khi Tasker khong khai gia (cung dinh dang TaskerCapabilityCard). */
function priceRangeLabel(priceMin: number | null | undefined, priceMax: number | null | undefined): string | null {
  if (priceMin == null && priceMax == null) return null
  const fmt = (value: number | null | undefined) => (value != null ? `${value.toLocaleString('vi-VN')}₫` : '—')
  return `${fmt(priceMin)} – ${fmt(priceMax)}`
}

/**
 * Hang chip cua Tasker: "Da xac minh danh tinh" (KYC VERIFIED), "% hoan tat", "Dung gio %" - dung chung cho the cong khai
 * va header trang Ho so cua toi de hai noi luon giong nhau. Phan tram chi hien khi co du lieu (khac null); khong chip nao
 * thi khong render gi.
 */
export function TaskerStatBadges({ identityVerified, performance }: { identityVerified: boolean, performance?: TaskerPerformance }) {
  const completion = performance?.completionRatePercent
  const onTime = performance?.onTimeRatePercent
  if (!identityVerified && completion == null && onTime == null) return null
  return (
    <div className="flex gap-2 flex-wrap">
      {identityVerified && <Badge tone="brand" icon="badge-check">Đã xác minh danh tính</Badge>}
      {completion != null && <Badge tone="success" icon="check-check">{completion}% hoàn thành thành công</Badge>}
      {onTime != null && <Badge tone="neutral" icon="clock">Đúng giờ {onTime}%</Badge>}
    </div>
  )
}

/**
 * The nang luc Tasker nhin tu Poster: ten, diem sao (kem luot danh gia), % hoan tat, % dung gio, khu vuc, gio ranh, so
 * viec da lam, ban kinh uu tien, gioi thieu, nhom dich vu da xac minh (the: so nam kinh nghiem + khoang gia) va muc
 * "Lich lam viec" rieng (gio linh hoat hoac cac khung gio). Khong co thong tin lien lac.
 * % chi hien khi da co du lieu (khac null).
 */
function TaskerProfileBody({ profile, reputation, performance }: { profile: PublicProfileResponse, reputation?: ReputationView, performance?: TaskerPerformance }) {
  const name = profile.fullName || 'Chưa đặt tên'
  const skills = profile.verifiedSkills ?? []
  const availabilityLines = summarizeAvailabilityLines(profile.availability ?? [])
  const isFlexible = profile.availabilityMode === 'FLEXIBLE'
  const hasRating = reputation != null && reputation.averageScore != null && reputation.reviewCount > 0

  return (
    <>
      <div className="flex gap-4 items-center flex-wrap">
        <Avatar name={name} src={profile.avatarUrl ?? undefined} size={80} verified={profile.identityVerified} />
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <strong style={{ fontSize: 'var(--fs-h3)', display: 'block' }}>{name}</strong>
          <div style={{ margin: '6px 0 10px' }}>
            {hasRating
              ? <TrustScore score={Math.round(reputation.averageScore! * 10) / 10} reviews={reputation.reviewCount} />
              : <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có đánh giá</span>}
          </div>
          <TaskerStatBadges identityVerified={profile.identityVerified} performance={performance} />
        </div>
      </div>

      <div className="flex gap-x-5 gap-y-2 flex-wrap" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        {profile.operatingArea && <MetaItem icon="map-pin">{profile.operatingArea}</MetaItem>}
        {profile.preferredRadiusKm != null && <MetaItem icon="locate-fixed">Bán kính ưu tiên {profile.preferredRadiusKm} km</MetaItem>}
        {performance && <MetaItem icon="briefcase">{performance.completedCount} việc đã hoàn tất</MetaItem>}
      </div>

      <div className="flex flex-col gap-2">
        <div className="tc-label">Giới thiệu</div>
        {profile.bio
          ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-body)', lineHeight: 1.6 }}>{profile.bio}</p>
          : (
              <div className="flex items-center gap-2" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)', border: 'var(--bw-hair) dashed var(--border)', fontSize: 'var(--fs-sm)', color: 'var(--text-faint)' }}>
                <Icon name="message-square" size={16} />Chưa có giới thiệu bản thân
              </div>
            )}
      </div>

      {skills.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="tc-label">Kỹ năng đã xác minh</div>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {skills.map((skill) => {
              const price = priceRangeLabel(skill.priceMin, skill.priceMax)
              return (
                <Card key={skill.categoryId} tone="sunken" padding="var(--sp-4)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }} title={`Xác minh ngày ${formatDate(skill.verifiedAt)}`}>
                  <div className="flex items-center justify-between gap-2">
                    <strong style={{ fontSize: 'var(--fs-sm)' }}>{skill.categoryName}</strong>
                    <Icon name="badge-check" size={16} style={{ color: 'var(--success)' }} />
                  </div>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{skill.yearsExperience} năm kinh nghiệm</span>
                  {price && <span className="tc-num" style={{ fontSize: 'var(--fs-sm)' }}>{price}</span>}
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {(isFlexible || availabilityLines.length > 0) && (
        <div className="flex flex-col gap-2">
          <div className="tc-label">Lịch làm việc</div>
          {isFlexible
            ? <span className="inline-flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)' }}><Icon name="clock" size={16} />Giờ linh hoạt — nhận việc bất cứ lúc nào</span>
            : availabilityLines.map((line) => (
                <span key={line} className="tc-num inline-flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)' }}><Icon name="clock" size={16} />{line}</span>
              ))}
        </div>
      )}
    </>
  )
}

/** Mot o chi so trong the "UY TÍN CHI TRẢ" - gia tri "—" khi null (chua co du lieu). */
function StatTile({ label, value }: { label: string, value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1" style={{ padding: 'var(--sp-3) var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)' }}>
      <span className="tc-num" style={{ fontSize: 'var(--fs-h3)' }}>{value}</span>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{label}</span>
    </div>
  )
}

/**
 * The "UY TÍN CHI TRẢ" cua Poster (2026-11-28, yeu cau nguoi dung) - 4 chi so giup Tasker danh gia
 * do tin cay thanh toan cua Poster truoc khi ung tuyen: so viec da dat, ty le giai ngan dung han
 * (Poster TU bam xac nhan truoc khi he thong tu dong chuyen sau 6h - V150), thoi gian giai ngan
 * trung binh, va so khieu nai dang mo. Dinh nghia chi tiet xem Javadoc PosterPerformance.
 */
function PosterTrustPaymentCard({ performance }: { performance: PosterPerformance }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="tc-label">Uy tín chi trả</div>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        <StatTile label="Việc đã đặt" value={performance.bookedCount} />
        <StatTile label="Thanh toán đúng hạn" value={performance.onTimePayoutRatePercent != null ? `${performance.onTimePayoutRatePercent}%` : '—'} />
        <StatTile label="Thời hạn thanh toán trung bình" value={performance.avgPayoutHours != null ? `${performance.avgPayoutHours} giờ` : '—'} />
        <StatTile label="Khiếu nại mở" value={performance.openComplaintsCount} />
      </div>
    </div>
  )
}

/**
 * The Poster nhin tu Tasker (2026-11-10): ten, diem sao (kem luot danh gia), khu vuc, loai dia diem, so viec da hoan tat,
 * gioi thieu va nhom viec thuong thue - day la nhung gi Tasker can truoc khi quyet dinh ung tuyen. KHONG co thong tin
 * lien lac, dia chi cu the hay luu y khi toi nha.
 */
function PosterProfileBody({ profile, reputation, performance }: { profile: PublicProfileResponse, reputation?: ReputationView, performance?: PosterPerformance }) {
  const name = profile.fullName || 'Chưa đặt tên'
  const hasRating = reputation != null && reputation.averageScore != null && reputation.reviewCount > 0
  const locationTypeLabel = LOCATION_TYPE_OPTIONS.find((o) => o.value === profile.locationType)?.label
  const jobCategories = profile.jobCategoryNames ?? []

  return (
    <>
      <div className="flex gap-4 items-center flex-wrap">
        <Avatar name={name} src={profile.avatarUrl ?? undefined} size={80} />
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <strong style={{ fontSize: 'var(--fs-h3)', display: 'block' }}>{name}</strong>
          <div style={{ marginTop: 6 }}>
            {hasRating
              ? <TrustScore score={Math.round(reputation.averageScore! * 10) / 10} reviews={reputation.reviewCount} />
              : <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có đánh giá</span>}
          </div>
        </div>
      </div>

      <div className="flex gap-x-5 gap-y-2 flex-wrap" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        {profile.operatingArea && <MetaItem icon="map-pin">{profile.operatingArea}</MetaItem>}
        {locationTypeLabel && <MetaItem icon="home">{locationTypeLabel}</MetaItem>}
        {performance && <MetaItem icon="briefcase">{performance.completedCount} việc đã hoàn tất</MetaItem>}
      </div>

      {performance && <PosterTrustPaymentCard performance={performance} />}

      <div className="flex flex-col gap-2">
        <div className="tc-label">Giới thiệu</div>
        {profile.bio
          ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-body)', lineHeight: 1.6 }}>{profile.bio}</p>
          : (
              <div className="flex items-center gap-2" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)', border: 'var(--bw-hair) dashed var(--border)', fontSize: 'var(--fs-sm)', color: 'var(--text-faint)' }}>
                <Icon name="message-square" size={16} />Chưa có giới thiệu bản thân
              </div>
            )}
      </div>

      {jobCategories.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="tc-label">Thường thuê việc</div>
          <div className="flex gap-2 flex-wrap">
            {jobCategories.map((categoryName) => <Badge key={categoryName} tone="neutral" icon="clipboard-list">{categoryName}</Badge>)}
          </div>
        </div>
      )}
    </>
  )
}

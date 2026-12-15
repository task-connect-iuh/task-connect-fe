import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { UrgentBadge } from '../../../features/tasks/UrgentBadge.tsx'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { Select } from '../../../components/Select.tsx'
import { KycStatus } from '@ds/components/marketplace/KycStatus'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../../../components/AppShell.tsx'
import { browseOpenTasks, getMyApplications } from '../../../api/tasks.ts'
import type { TaskFeedItemResponse } from '../../../api/tasks.ts'
import { ApiError } from '../../../api/client.ts'
import { toKycStatusState, useTaskerEligibility } from '../../../features/tasker/useTaskerEligibility.ts'
import { formatDistance } from './TaskerJobsPage.tsx'
import { CATEGORY_ICON_BY_NAME } from '../../tasks/pages/MyTasksPage.tsx'

type SortMode = 'newest' | 'nearest' | 'pay'

// Cac muc ban kinh de Tasker loc viec theo khoang cach tu dia chi ho so (2026-10-27, yeu cau nguoi
// dung) - gia tri la km, 'all' = khong loc. Danh sach muc la lua chon giao dien (chua co trong
// docs/, khac OQ-02 ve ban kinh ghep viec cua Poster), de doi o 1 cho nay.
const RADIUS_OPTIONS_KM = [2, 5, 10, 20, 50]
const RADIUS_SELECT_OPTIONS = [
  { value: 'all', label: 'Tất cả khoảng cách' },
  ...RADIUS_OPTIONS_KM.map((km) => ({ value: String(km), label: `${km} km` })),
]

function formatScheduleLabel(iso: string | null) {
  if (!iso) return 'Thời gian thoả thuận'
  const date = new Date(iso)
  const weekday = date.toLocaleDateString('vi-VN', { weekday: 'long' })
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${time}`
}

interface FeedJobCardProps {
  job: TaskFeedItemResponse
  eligible: boolean
  previouslyWithdrawn: boolean
  onClick: () => void
}

/** The che 1 viec trong feed - phong theo bo cuc TaskRow cua MyTasksPage.tsx (Poster) de dong
 * bo giao dien giua 2 vai tro. Chi hien khoang cach (job.distanceKm, 2026-10-15), KHONG hien
 * dia chi day du o the - dia chi day du chi hien o trang chi tiet sau khi bam vao (yeu cau
 * nguoi dung). Fallback ve dia chi neu Tasker chua khai bao toa do ho so (distanceKm null) de
 * dong meta khong bi rong. KHONG hien so nguoi ung tuyen (yeu cau nguoi dung: tang bao mat,
 * khong lo so luong doi thu canh tranh cho Tasker khac xem). previouslyWithdrawn: don gan nhat
 * cua chinh Tasker cho viec nay dang WITHDRAWN - nhac lai bang Badge tone="info" (cung hang voi
 * badge "Can chung chi"), khong chan ung tuyen lai.
 * Anh hien trang (2026-11-04, yeu cau nguoi dung): viec co anh thi hien anh dau tien thanh 1 KHOI
 * ANH BIA tren dau the, rong het phan noi dung, cao 144px (+N neu nhieu anh). Da thu 2 phuong an
 * truoc (o vuong 80px o goc phai, roi cot doc ben phai) - nguoi dung chon lai anh tren dau. Anh
 * KHONG tran sat vien the (nguoi dung yeu cau giu khoang trong xung quanh): the van padding
 * --sp-4, khoi anh bo goc --r-md rieng. Anh la ban goc tren S3 (chua co ban thu nho) nen loading="lazy".
 * Viec KHONG anh / URL hong (2026-11-07, yeu cau nguoi dung - dao nguoc quy tac "giu nguyen the"
 * truoc do): van dat khoi bia cung chieu cao nhung nen xam + icon nhom dich vu, vi 2 the co/khong
 * anh nam canh nhau trong luoi 2 cot bi lech chieu cao, de trong 1 khoang lon rat xau. */
function FeedJobCard({ job, eligible, previouslyWithdrawn, onClick }: FeedJobCardProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const coverUrl = !imageFailed ? job.imageUrls[0] : undefined
  const extraImageCount = job.imageUrls.length - 1
  return (
    <Card
      interactive
      padding="var(--sp-4)"
      onClick={onClick}
      style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}
    >
      <div style={{ position: 'relative', width: '100%', height: 'calc(var(--sp-20) + var(--sp-16))', borderRadius: 'var(--r-md)', overflow: 'hidden', background: 'var(--bg-sunken)', flexShrink: 0 }}>
        {!coverUrl && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', opacity: 0.55 }}>
            <Icon name={CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'wrench'} size={40} />
          </div>
        )}
        {coverUrl && (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
            style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        {coverUrl && extraImageCount > 0 && (
          <span
            className="tc-num"
            aria-label={`Còn ${extraImageCount} ảnh khác`}
            style={{
              position: 'absolute', right: 'var(--sp-2)', bottom: 'var(--sp-2)', padding: '0 var(--sp-2)',
              borderRadius: 'var(--r-pill)', background: 'var(--teal-900)', color: 'var(--on-deep)',
              fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)',
            }}
          >
            +{extraImageCount}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Badge tone="brand">{job.categoryName}</Badge>
          {job.urgent && <UrgentBadge />}
          {!eligible && <Badge tone="warning" icon="lock">Cần chứng chỉ</Badge>}
        </div>
        {/* Toi da 2 dong, qua thi "..." (yeu cau nguoi dung 2026-11-04) - khop numberOfLines={2} o mobile TaskerFeedScreen.tsx.
            title= de re chuot xem du tieu de. */}
        <strong
          title={job.title}
          style={{
            fontSize: 'var(--fs-body-lg)', lineHeight: 1.35, color: 'var(--text-title)',
            display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', overflowWrap: 'anywhere',
          }}
        >
          {job.title}
        </strong>
        <div className="flex flex-wrap gap-3" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
          <span className="flex items-center gap-1">
            <Icon name="map-pin" size={15} />
            {job.distanceKm != null ? `Cách ${formatDistance(job.distanceKm)}` : job.addressText}
          </span>
          <span className="flex items-center gap-1"><Icon name="clock" size={15} />{formatScheduleLabel(job.scheduledAt)}</span>
        </div>
        {job.budgetAmount != null
          ? <MoneyAmount value={job.budgetAmount} size="md" />
          : <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Ngân sách thoả thuận</span>}
        {previouslyWithdrawn && (
          <Badge tone="info" icon="history" style={{ alignSelf: 'flex-start' }}>Bạn từng ứng tuyển việc này</Badge>
        )}
      </div>
    </Card>
  )
}

/**
 * Viec quanh ban (UC10, phan tim/duyet viec) - Tasker. Danh muc loc dung DUNG 5 nhom dich vu
 * that tu listServiceCategories() (khong hardcode), va danh dau "Can chung chi" cho viec thuoc
 * nhom Tasker CHUA co ky nang VERIFIED (thuc thi that o TaskerJobDetailPage khi bam Gui ung
 * tuyen, o day chi la goi y truoc). Danh sach viec goi that qua browseOpenTasks() (module Task,
 * khong con la MOCK_FEED_JOBS - xem docs/TASK-MODULE-SPLIT.md). Loc theo tu khoa + danh muc +
 * ban kinh (2026-10-27, yeu cau nguoi dung - loc phia FE tren distanceKm BE da tra san, chi hien
 * khi Tasker da khai bao dia chi ho so; khong lien quan Matching/Redis Geo hay OQ-02) va sap theo
 * moi nhat/gan nhat (theo distanceKm, chi khi co dia chi ho so)/tra cao. KHONG hien so nguoi ung
 * tuyen (yeu cau nguoi dung, tang bao mat). Chi role TASKER vao duoc (RoleGuard o App.tsx).
 */
export function TaskerFeedPage() {
  const navigate = useNavigate()
  const { ready, loadError: eligibilityError, categories, kycStatus, isEligibleForCategory } = useTaskerEligibility()
  const [jobs, setJobs] = useState<TaskFeedItemResponse[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [q, setQ] = useState('')
  const [categoryId, setCategoryId] = useState<string>('all')
  const [sort, setSort] = useState<SortMode>('newest')
  // Ban kinh loc theo distanceKm ('all' = khong loc) - xem RADIUS_OPTIONS_KM.
  const [radius, setRadius] = useState<string>('all')
  // Chi dung de nhac "Ban tung ung tuyen viec nay" tren the feed - loi tai khong chan xem/ung
  // tuyen feed nen bo qua lang le, khong hien Alert loadError rieng cho no.
  const [withdrawnTaskIds, setWithdrawnTaskIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    browseOpenTasks()
      .then(setJobs)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách công việc.'))
    getMyApplications()
      .then((applications) => {
        const latestByTask = new Map<string, (typeof applications)[number]>()
        for (const application of applications) {
          const latest = latestByTask.get(application.taskId)
          if (!latest || new Date(application.createdAt).getTime() > new Date(latest.createdAt).getTime()) {
            latestByTask.set(application.taskId, application)
          }
        }
        const ids = new Set<string>()
        for (const [taskId, application] of latestByTask) {
          if (application.status === 'WITHDRAWN') ids.add(taskId)
        }
        setWithdrawnTaskIds(ids)
      })
      .catch(() => {})
  }, [])

  // Tasker da khai bao dia chi/toa do ho so <=> BE tra distanceKm khac null (xem Javadoc
  // TaskFeedItemResponse.distanceKm) - chi khi do moi hien o loc ban kinh, neu khong khong co gi de loc.
  const hasProfileLocation = useMemo(() => (jobs ?? []).some((job) => job.distanceKm != null), [jobs])
  const radiusKm = hasProfileLocation && radius !== 'all' ? Number(radius) : null

  const filtered = useMemo(() => {
    const list = (jobs ?? [])
      .filter((job) => categoryId === 'all' || job.categoryId === categoryId)
      .filter((job) => job.title.toLowerCase().includes(q.toLowerCase()))
      .filter((job) => radiusKm == null || (job.distanceKm != null && job.distanceKm <= radiusKm))
    return [...list].sort((a, b) => {
      if (sort === 'pay') return (b.budgetAmount ?? 0) - (a.budgetAmount ?? 0)
      // Gan nhat: distanceKm tang dan, viec khong co khoang cach (null) xuong cuoi.
      if (sort === 'nearest') return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [jobs, q, categoryId, sort, radiusKm])

  return (
    <AppShell
      navValue="feed"
      title="Việc quanh bạn"
      subtitle={radiusKm != null ? `5 nhóm dịch vụ điện – nước · bán kính ${radiusKm} km` : '5 nhóm dịch vụ điện – nước'}
    >
      {(loadError || eligibilityError) && <Alert tone="danger" title="Không tải được dữ liệu">{loadError || eligibilityError}</Alert>}

      {ready && kycStatus !== 'VERIFIED' && (
        <KycStatus
          state={toKycStatusState(kycStatus)}
          reason={
            kycStatus === 'VERIFYING'
              ? 'Hồ sơ của bạn đang chờ duyệt (thường trong 24 giờ). Bạn xem được toàn bộ feed, nhưng chưa thể ứng tuyển.'
              : kycStatus === 'REJECTED'
                ? 'Hồ sơ xác minh danh tính bị từ chối. Nộp lại để có thể ứng tuyển việc.'
                : 'Bạn cần xác minh danh tính (KYC) trước khi ứng tuyển việc.'
          }
          action={
            <Button size="sm" variant="secondary" onClick={() => navigate('/xac-thuc-danh-tinh')}>
              {kycStatus === 'VERIFYING' || kycStatus === 'REJECTED' ? 'Xem hồ sơ xác minh' : 'Đến xác minh'}
            </Button>
          }
          style={{ marginBottom: 'var(--sp-5)' }}
        />
      )}

      <div className="tc-cols-rail-left" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
        <div className="flex flex-col gap-5 tc-sticky-rail">
          <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
            <Field label="Từ khoá">
              <Input icon="search" placeholder="sửa điện, sửa nước…" value={q} onChange={(e) => setQ(e.target.value)} />
            </Field>
            {hasProfileLocation && (
              <Field label="Bán kính" hint="Tính từ địa chỉ trong hồ sơ của bạn">
                <Select value={radius} options={RADIUS_SELECT_OPTIONS} onChange={(e) => setRadius(e.target.value)} />
              </Field>
            )}
            <div>
              <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Danh mục</div>
              <div className="flex flex-col items-start gap-2">
                <Chip selected={categoryId === 'all'} onClick={() => setCategoryId('all')}>Tất cả danh mục</Chip>
                {(categories ?? []).map((c) => (
                  <Chip key={c.id} selected={categoryId === c.id} onClick={() => setCategoryId(c.id)}>{c.name}</Chip>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            {/* Tab "Gần nhất" chỉ có khi Tasker đã khai báo địa chỉ hồ sơ (có distanceKm để sắp). */}
            <Tabs
              value={sort}
              onChange={(v) => setSort(v as SortMode)}
              tabs={[
                { value: 'newest', label: 'Mới nhất' },
                ...(hasProfileLocation ? [{ value: 'nearest', label: 'Gần nhất' }] : []),
                { value: 'pay', label: 'Trả cao' },
              ]}
              style={{ flex: 1, gap: 'var(--sp-8)' }}
            />
            <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{filtered.length} việc</span>
          </div>

          <div className="tc-cols-2" style={{ gap: 'var(--sp-4)' }}>
            {filtered.map((job) => (
              <FeedJobCard
                key={job.id}
                job={job}
                eligible={isEligibleForCategory(job.categoryId)}
                previouslyWithdrawn={withdrawnTaskIds.has(job.id)}
                onClick={() => navigate(`/tim-viec/${job.id}`)}
              />
            ))}
          </div>

          {jobs && filtered.length === 0 && (
            <EmptyState
              icon="search-x"
              title="Không có việc nào khớp bộ lọc"
              action={<Button variant="secondary" size="sm" onClick={() => { setQ(''); setCategoryId('all'); setRadius('all') }}>Xoá bộ lọc</Button>}
            >
              Thử đổi từ khoá, tăng bán kính hoặc bỏ bớt danh mục.
            </EmptyState>
          )}
        </div>
      </div>
    </AppShell>
  )
}

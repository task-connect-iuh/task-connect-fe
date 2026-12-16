import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { listPublicTasks } from '../../../api/publicTasks.ts'
import type { PublicTaskItem } from '../../../api/publicTasks.ts'
import { ApiError } from '../../../api/client.ts'
import { PublicTopBar } from '../../../features/public/PublicTopBar.tsx'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { CATEGORY_ICON_BY_NAME, formatWeekdayTime } from '../../../features/tasks/pages/MyTasksPage.tsx'

/** The 1 viec cong khai - KHONG co dia chi/khoang cach/Poster/anh (BE khong tra, xem PublicTaskItem), chi tieu de, danh muc, gio hen, ngan sach. */
function PublicJobCard({ job, onClick }: { job: PublicTaskItem, onClick: () => void }) {
  return (
    <Card interactive padding="var(--sp-4)" onClick={onClick} style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <div className="flex items-center gap-2">
        <Icon name={CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'wrench'} size={18} strokeColor="var(--text-muted)" />
        <Badge tone="brand">{job.categoryName}</Badge>
      </div>
      <strong
        title={job.title}
        style={{
          fontSize: 'var(--fs-body-lg)', lineHeight: 1.35, color: 'var(--text-title)',
          display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', overflowWrap: 'anywhere',
        }}
      >
        {job.title}
      </strong>
      <p
        className="m-0"
        style={{
          fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5,
          display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', overflowWrap: 'anywhere',
        }}
      >
        {job.description}
      </p>
      <span className="flex items-center gap-1" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        <Icon name="clock" size={15} />{job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thời gian thoả thuận'}
      </span>
      {job.budgetAmount != null
        ? <MoneyAmount value={job.budgetAmount} size="md" />
        : <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Ngân sách thoả thuận</span>}
    </Card>
  )
}

/**
 * Danh sach viec dang mo cho KHACH chua dang nhap (che do khach, 2026-11-12) tai "/viec-dang-mo" - khong boc RoleGuard/
 * GuestGuard, nguoi da dang nhap van xem duoc. Goi GET /public/tasks (toi da 30 viec moi nhat, BE gioi han); loc tu khoa + danh muc
 * lam phia FE tren danh sach da tai, danh muc suy ra tu chinh danh sach (khong co endpoint danh muc cong khai). KHONG hien dia chi,
 * khoang cach, anh, thong tin Poster (quyet dinh an vi tri + an Poster); dia chi day du chi hien cho Tasker sau khi dang nhap o /tim-viec.
 */
export function PublicJobsPage() {
  const navigate = useNavigate()
  const hasSession = useAuthStore((state) => state.session !== null)
  const [jobs, setJobs] = useState<PublicTaskItem[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [q, setQ] = useState('')
  const [categoryId, setCategoryId] = useState<string>('all')

  useEffect(() => {
    listPublicTasks()
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co viec nao dang mo); neu
      // khong guard, "jobs !== null" o duoi van true (undefined !== null) roi jobs.length crash (2026-12-01).
      .then((list) => setJobs(list ?? []))
      .catch((error) => {
        // 429 tu rate limit theo IP co thong diep rieng cua BE - hien nguyen van de khach biet cho thu lai.
        setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách công việc. Kiểm tra mạng rồi thử lại.')
      })
  }, [])

  // Danh muc suy ra tu danh sach da tai, giu thu tu xuat hien dau tien.
  const categories = useMemo(() => {
    const seen = new Map<string, string>()
    for (const job of jobs ?? []) if (!seen.has(job.categoryId)) seen.set(job.categoryId, job.categoryName)
    return [...seen].map(([id, name]) => ({ id, name }))
  }, [jobs])

  const filtered = useMemo(() => (jobs ?? [])
    .filter((job) => categoryId === 'all' || job.categoryId === categoryId)
    .filter((job) => job.title.toLowerCase().includes(q.trim().toLowerCase())), [jobs, categoryId, q])

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-app)', color: 'var(--text-body)' }}>
      <PublicTopBar />
      <div className="max-w-container mx-auto flex flex-col gap-6 px-4 md:px-8 py-8">
        <div className="flex flex-col gap-2">
          <h1 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', fontWeight: 'var(--fw-black)', color: 'var(--text-title)' }}>
            Việc đang mở
          </h1>
          <p className="m-0" style={{ color: 'var(--text-muted)' }}>
            Xem những công việc điện, nước đang cần người nhận. Địa chỉ và thông tin người đăng chỉ hiện sau khi bạn đăng nhập với vai trò Tasker.
          </p>
        </div>

        {loadError && <Alert tone="danger" title="Không tải được danh sách">{loadError}</Alert>}

        {!loadError && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              <Field label="Tìm việc">
                <Input icon="search" placeholder="sửa điện, sửa nước…" value={q} onChange={(e) => setQ(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Chip selected={categoryId === 'all'} onClick={() => setCategoryId('all')}>Tất cả danh mục</Chip>
                {categories.map((c) => (
                  <Chip key={c.id} selected={categoryId === c.id} onClick={() => setCategoryId(c.id)}>{c.name}</Chip>
                ))}
              </div>
            </div>

            {jobs === null && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải danh sách việc…</span>}

            {jobs !== null && jobs.length === 0 && (
              <EmptyState icon="briefcase" title="Hiện chưa có việc nào đang mở">
                Hãy quay lại sau, hoặc đăng ký tài khoản để được báo khi có việc mới.
              </EmptyState>
            )}

            {jobs !== null && jobs.length > 0 && filtered.length === 0 && (
              <EmptyState
                icon="search-x"
                title="Không có việc nào khớp bộ lọc"
                action={<Button variant="secondary" size="sm" onClick={() => { setQ(''); setCategoryId('all') }}>Xoá bộ lọc</Button>}
              >
                Thử đổi từ khoá hoặc bỏ bớt danh mục.
              </EmptyState>
            )}

            {filtered.length > 0 && (
              <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                {filtered.map((job) => (
                  <PublicJobCard key={job.id} job={job} onClick={() => navigate(`/viec-dang-mo/${job.id}`)} />
                ))}
              </div>
            )}
          </div>
        )}

        {!hasSession && (
          <Card padding="var(--sp-5)" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--sp-4)' }}>
            <div className="flex-1" style={{ minWidth: 220 }}>
              <strong style={{ color: 'var(--text-title)' }}>Muốn ứng tuyển hoặc đăng việc?</strong>
              <p className="m-0" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Tạo tài khoản miễn phí để xem địa chỉ, chat với người đăng và nhận việc.</p>
            </div>
            <Link to="/dang-ky"><Button variant="primary" icon="user-plus">Tạo tài khoản</Button></Link>
            <Link to="/dang-nhap"><Button variant="secondary">Đăng nhập</Button></Link>
          </Card>
        )}
      </div>
    </div>
  )
}

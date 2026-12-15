import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Icon } from '@ds/components/core/Icon'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { getPublicTask } from '../../../api/publicTasks.ts'
import type { PublicTaskItem } from '../../../api/publicTasks.ts'
import { ApiError } from '../../../api/client.ts'
import { PublicTopBar } from '../../../features/public/PublicTopBar.tsx'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { SUPPLIES_STATUS_LABELS } from '../../../utils/suppliesStatus.ts'
import { CATEGORY_ICON_BY_NAME, formatWeekdayTime } from '../../../features/tasks/pages/MyTasksPage.tsx'

/**
 * Chi tiet 1 viec dang mo cho KHACH (che do khach, 2026-11-12) tai "/viec-dang-mo/:taskId" - khong boc guard. KHONG co dia chi,
 * ban do, anh, thong tin Poster (BE khong tra). Hanh dong tuy trang thai dang nhap: khach -> dang nhap/dang ky (deep-link ve
 * /tim-viec/:taskId, trang ung tuyen that cua Tasker); Tasker -> sang /tim-viec/:taskId; Poster -> nhac doi vai tro Tasker. Luu y: sau khi
 * dang nhap, vai tro mac dinh la Poster nen deep-link /tim-viec co the bi RoleGuard day ve /tong-quan den khi Tasker bam "Nhan viec" o RoleSwitcher.
 */
export function PublicJobDetailPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const session = useAuthStore((state) => state.session)
  const activeRole = useAuthStore((state) => state.activeRole)
  const [job, setJob] = useState<PublicTaskItem | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!taskId) return
    let cancelled = false
    getPublicTask(taskId)
      .then((response) => { if (!cancelled) setJob(response) })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.code === 'TSK-404-TASK_NOT_FOUND') setNotFound(true)
        else setLoadError(error instanceof ApiError ? error.message : 'Không tải được công việc. Kiểm tra mạng rồi thử lại.')
      })
    return () => { cancelled = true }
  }, [taskId])

  const applyPath = `/tim-viec/${taskId}`

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-app)', color: 'var(--text-body)' }}>
      <PublicTopBar />
      <div className="max-w-content mx-auto flex flex-col gap-6 px-4 md:px-8 py-8">
        <Link to="/viec-dang-mo" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}>
          ← Danh sách việc đang mở
        </Link>

        {loadError && <Alert tone="danger" title="Không tải được công việc">{loadError}</Alert>}

        {notFound && (
          <EmptyState
            icon="search-x"
            title="Việc này không còn mở"
            action={<Link to="/viec-dang-mo"><Button variant="secondary" size="sm">Xem việc khác</Button></Link>}
          >
            Công việc đã có người nhận, đã bị huỷ hoặc không tồn tại.
          </EmptyState>
        )}

        {!job && !notFound && !loadError && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải công việc…</span>}

        {job && (
          <>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Icon name={CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'wrench'} size={18} strokeColor="var(--text-muted)" />
                <Badge tone="brand">{job.categoryName}</Badge>
              </div>
              <h1 className="m-0" style={{ fontSize: 'var(--fs-h1)', lineHeight: 'var(--lh-h1)', fontWeight: 'var(--fw-black)', color: 'var(--text-title)', overflowWrap: 'anywhere' }}>
                {job.title}
              </h1>
            </div>

            <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
              <div>
                <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Mô tả công việc</div>
                <p className="m-0" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.6 }}>{job.description}</p>
              </div>
              <div className="flex flex-col">
                <DataRow label="Thời gian" value={job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thoả thuận'} />
                <DataRow label="Tình trạng vật tư" value={SUPPLIES_STATUS_LABELS[job.suppliesStatus]} />
                <DataRow label="Địa điểm" value="Hiện sau khi đăng nhập" />
              </div>
              <div>
                <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Ngân sách</div>
                {job.budgetAmount != null
                  ? <MoneyAmount value={job.budgetAmount} size="lg" />
                  : <span style={{ color: 'var(--text-muted)' }}>Ngân sách thoả thuận</span>}
              </div>
            </Card>

            <Card padding="var(--sp-5)" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--sp-4)' }}>
              {!session && (
                <>
                  <div className="flex-1" style={{ minWidth: 220 }}>
                    <strong style={{ color: 'var(--text-title)' }}>Muốn nhận việc này?</strong>
                    <p className="m-0" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đăng nhập để xem địa chỉ chính xác và gửi ứng tuyển.</p>
                  </div>
                  <Link to="/dang-nhap" state={{ from: applyPath }}><Button variant="primary" icon="log-in">Đăng nhập để ứng tuyển</Button></Link>
                  <Link to="/dang-ky"><Button variant="secondary" icon="user-plus">Tạo tài khoản</Button></Link>
                </>
              )}
              {session && activeRole === 'tasker' && (
                <>
                  <div className="flex-1" style={{ minWidth: 220 }}>
                    <strong style={{ color: 'var(--text-title)' }}>Bạn đã đăng nhập</strong>
                    <p className="m-0" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Mở trang ứng tuyển để xem địa chỉ và gửi đề nghị.</p>
                  </div>
                  <Link to={applyPath}><Button variant="primary" icon="send">Xem và ứng tuyển</Button></Link>
                </>
              )}
              {session && activeRole !== 'tasker' && (
                <div className="flex-1" style={{ minWidth: 220 }}>
                  <strong style={{ color: 'var(--text-title)' }}>Muốn nhận việc này?</strong>
                  <p className="m-0" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    Bấm "Nhận việc" ở thanh trên cùng của Tổng quan để chuyển sang vai trò Tasker, rồi mở lại việc này tại mục Tìm việc.
                  </p>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  )
}

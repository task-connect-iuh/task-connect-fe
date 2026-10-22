import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { KycStatus } from '@ds/components/marketplace/KycStatus'
import { LifecycleTracker } from '@ds/components/marketplace/LifecycleTracker'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { StatusPill } from '@ds/components/marketplace/StatusPill'
import { TaskCard } from '@ds/components/marketplace/TaskCard'
import { AppShell } from '../components/AppShell.tsx'
import { PlatformFeeObligationBanner } from '../features/tasks/components/PlatformFeeObligationBanner.tsx'
import { ApiError } from '../api/client.ts'
import { browseOpenTasks, getMyApplications, getMyEarnings, getMyTasks } from '../api/tasks.ts'
import type { EarningLedgerEntry, MyApplicationResponse, TaskFeedItemResponse, TaskResponse } from '../api/tasks.ts'
import { getSystemParameters } from '../api/systemParameters.ts'
import { getOverviewSummary } from '../api/payment.ts'
import type { OverviewSummary } from '../api/payment.ts'
import { formatVnd } from '../features/chat/chatFormat.ts'
import type { NotificationItemResponse } from '../api/notifications.ts'
import { posterNeedsAction } from '../features/tasks/needsAction.ts'
import { resolveNotificationTarget } from '../features/notifications/notificationDisplay.ts'
import { NotificationRow } from '../features/notifications/NotificationRow.tsx'
import { useNotificationFeed } from '../features/notifications/useNotificationFeed.ts'
import { toKycStatusState, useTaskerEligibility } from '../features/tasker/useTaskerEligibility.ts'
import { useAuthStore } from '../stores/useAuthStore.ts'
import {
  CATEGORY_ICON_BY_NAME, TASK_STATUS_LABEL, TASK_STATUS_TONE, formatWeekdayTime, lifecycleStepFor, needsActionSummary,
} from './MyTasksPage.tsx'
import { applicationLifecycleStep, applicationStatusBadge, formatBudget, formatDistance } from './TaskerJobsPage.tsx'

// Man Tong quan sau dang nhap, danh cho ca Poster va Tasker. Rebuild 2026-10-18 theo mockup
// hop nhat moi nguoi dung gui (file .html xuat tu mot ban "dc" dung chung 1 prop role cho ca 2
// vai tro) - bo cuc bam sat mockup do (the tien, "Can ban xu ly", the viec noi bat, "Thong ke",
// goi y viec moi), nhung VAN giu nguyen tac cu: du lieu lay THAT tu module Task/Matching da
// hien thuc (xem api/tasks.ts), module Payment/Review chua co endpoint tong hop (vi/so du, diem
// uy tin) nen 2 nhom do KHONG xuat hien o day (bo the TrustScore/toggle "Dang nhan viec" khong
// co API thuc, bo placeholder "—" rai rac nhu ban truoc) thay vi bia so. Muc "Can ban xu ly" va
// "Thong ke" moi hoan toan tu suy ra tu du lieu Task/Application THAT da goi san (dem viec theo
// thang/danh muc) - KHONG co so tien, dung mau teal (khong amber, guardrail 5 CLAUDE.md "Amber
// chi danh cho tien") vi day la dem viec.

/** 1 thong bao gan nhat, dung chung cho rail phai cua ca 2 vai tro - tai su dung dung logic dieu huong cua NotificationPanel.tsx de khong lech hanh vi bam. */
function OverviewNotificationsCard() {
  const navigate = useNavigate()
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const { visibleItems, loading, loadError, markRead } = useNotificationFeed(3)

  const handleOpen = async (item: NotificationItemResponse) => {
    if (!item.read) await markRead(item.id)
    const target = await resolveNotificationTarget(item)
    if (target?.role && target.role !== activeRole) setActiveRole(target.role)
    if (target) navigate(target.path, { state: target.state })
  }

  return (
    <Card padding="var(--sp-5)">
      <div className="flex items-center justify-between mb-3">
        <div className="tc-label">Thông báo</div>
        <Button variant="ghost" size="sm" iconAfter="arrow-right" onClick={() => navigate('/thong-bao')}>Xem tất cả</Button>
      </div>
      {loadError && <Alert tone="danger" title="Không tải được thông báo">{loadError}</Alert>}
      {!loading && !loadError && visibleItems.length === 0 && (
        <EmptyState icon="bell-off" title="Chưa có thông báo nào">Thông báo về việc và tin nhắn sẽ hiện ở đây.</EmptyState>
      )}
      {visibleItems.map((item) => (
        <NotificationRow key={item.id} item={item} onClick={() => handleOpen(item)} />
      ))}
    </Card>
  )
}

interface ActionRowData {
  key: string
  tone: 'warning' | 'money'
  icon: string
  title: string
  text: string
  meta?: string
  onClick: () => void
}

// Cung 2 cap mau voi Badge.jsx (TONES.warning/money) - khong bia token moi.
const ACTION_TONE_STYLE: Record<'warning' | 'money', { bg: string; fg: string }> = {
  warning: { bg: 'var(--warning-tint)', fg: 'var(--amber-700)' },
  money: { bg: 'var(--money-tint)', fg: 'var(--amber-700)' },
}

/** 1 dong trong muc "Cần bạn xử lý" - dong bam duoc trong 1 khoi chung (khong phai the rieng), dieu huong thang den viec/don lien quan. isLast an duong ke duoi cung. */
function ActionListRow({ tone, icon, title, text, meta, onClick, isLast }: Omit<ActionRowData, 'key'> & { isLast: boolean }) {
  const toneStyle = ACTION_TONE_STYLE[tone]
  const [hover, setHover] = useState(false)
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="flex items-center gap-4"
      style={{
        padding: 'var(--sp-4) var(--sp-5)',
        borderBottom: isLast ? 'none' : 'var(--bw-hair) solid var(--border-subtle)',
        background: hover ? 'var(--teal-50)' : 'transparent',
        cursor: 'pointer',
        transition: 'background var(--dur-fast) var(--ease)',
      }}
    >
      <span style={{
        width: 36, height: 36, borderRadius: 'var(--r-sm)', flex: '0 0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: toneStyle.bg, color: toneStyle.fg,
      }}>
        <Icon name={icon} size={18} />
      </span>
      <div className="flex-1" style={{ minWidth: 0 }}>
        <strong style={{ fontSize: 'var(--fs-body)' }}>{title}</strong>
        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.5 }}>{text}</div>
        {meta && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{meta}</div>}
      </div>
      <Icon name="chevron-right" size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
    </div>
  )
}

/**
 * Khoi muc "Cần bạn xử lý" - gop chung cac dong hanh dong vao 1 khoi vien bo duy nhat (khong
 * tach moi dong 1 the rieng - yeu cau nguoi dung 2026-10-18), moi dong cach nhau 1 duong ke
 * hairline. `rows` o day da duoc caller gioi han toi da 3 dong CU NHAT (xem sort o
 * PosterOverview/TaskerOverview) truoc khi truyen vao.
 */
function NeedsActionSection({ rows, loaded, jobsHref }: { rows: ActionRowData[]; loaded: boolean; jobsHref: string }) {
  const navigate = useNavigate()
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <h2 style={{ fontSize: 'var(--fs-h3)', flex: 1 }}>Cần bạn xử lý</h2>
        <Button variant="ghost" size="sm" iconAfter="arrow-right" onClick={() => navigate(jobsHref)}>Mở Việc của tôi</Button>
      </div>
      {rows.length > 0 && (
        <Card padding="0" style={{ overflow: 'hidden' }}>
          {rows.map(({ key, ...row }, index) => (
            <ActionListRow key={key} {...row} isLast={index === rows.length - 1} />
          ))}
        </Card>
      )}
      {rows.length === 0 && loaded && (
        <EmptyState icon="circle-check" title="Không có gì cần xử lý ngay">Mọi việc đang ổn, quay lại sau nhé.</EmptyState>
      )}
    </section>
  )
}

interface MonthBar { key: string; label: string; done: number; active: number }

/** 6 thang gan nhat tinh tu thang hien tai, lam khung co dinh cho bieu do cot. */
function lastSixMonthKeys(): { key: string; label: string }[] {
  const now = new Date()
  const months: { key: string; label: string }[] = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: `Th${d.getMonth() + 1}` })
  }
  return months
}

/** Dem so viec/don theo thang tao (createdAt), tach done/active - dung cho bieu do cot "Thong ke". */
function buildMonthlyBars(items: { createdAt: string; isDone: boolean }[]): MonthBar[] {
  const months = lastSixMonthKeys()
  const buckets = new Map(months.map((m) => [m.key, { ...m, done: 0, active: 0 }]))
  for (const item of items) {
    const d = new Date(item.createdAt)
    const bucket = buckets.get(`${d.getFullYear()}-${d.getMonth()}`)
    if (!bucket) continue
    if (item.isDone) bucket.done += 1
    else bucket.active += 1
  }
  return months.map((m) => buckets.get(m.key)!)
}

interface CategoryStat { name: string; count: number }
interface KpiStat { label: string; value: string }

/**
 * Khoi "Thống kê" dung chung Poster/Tasker - CHI tinh tu du lieu Task/Application THAT da goi
 * san (dem viec theo thang/danh muc), KHONG co so tien vi module Payment chua co endpoint tong
 * hop (quyet dinh nguoi dung 2026-10-18). Mau teal (khong dung amber) vi day la dem viec, khong
 * phai tien - xem guardrail 5 CLAUDE.md "Amber chi danh cho tien".
 */
function StatsSection({ doneLabel, doneTotal, activeTotal, bars, categories, kpis }: {
  doneLabel: string
  doneTotal: number
  activeTotal: number
  bars: MonthBar[]
  categories: CategoryStat[]
  kpis: KpiStat[]
}) {
  const maxBarTotal = Math.max(1, ...bars.map((b) => b.done + b.active))
  const maxCategoryCount = Math.max(1, ...categories.map((c) => c.count))
  const barAreaHeight = 140

  return (
    <section className="flex flex-col gap-3">
      <h2 style={{ fontSize: 'var(--fs-h3)' }}>Thống kê</h2>
      <Card padding="var(--sp-5)">
        <div className="flex flex-col gap-5">
          <div className="flex gap-6 flex-wrap items-end">
            <div style={{ flex: 1, minWidth: 200 }}>
              <div className="tc-label">{doneLabel}</div>
              <div className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 800, color: 'var(--text-title)' }}>{doneTotal}</div>
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{activeTotal} việc đang chạy · 6 tháng gần nhất</div>
            </div>
            <div className="flex gap-4 flex-wrap" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-body)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--teal-500)' }} />Hoàn tất
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--teal-200)' }} />Đang chạy
              </span>
            </div>
          </div>

          <div>
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${bars.length}, 1fr)`, alignItems: 'end', height: barAreaHeight + 24, borderBottom: 'var(--bw) solid var(--border)' }}
            >
              {bars.map((bar) => (
                <div key={bar.key} className="flex flex-col items-center justify-end gap-1.5" style={{ height: '100%' }}>
                  {(bar.done + bar.active) > 0 && (
                    <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--text-body)' }}>{bar.done + bar.active}</span>
                  )}
                  <div style={{ width: '100%', maxWidth: 'var(--sp-10)', display: 'flex', flexDirection: 'column', borderRadius: 'var(--r-sm) var(--r-sm) 0 0', overflow: 'hidden' }}>
                    <div style={{ height: `${(bar.active / maxBarTotal) * barAreaHeight}px`, background: 'var(--teal-200)' }} />
                    <div style={{ height: `${(bar.done / maxBarTotal) * barAreaHeight}px`, background: 'var(--teal-500)' }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${bars.length}, 1fr)` }}>
              {bars.map((bar) => (
                <span key={bar.key} className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', textAlign: 'center' }}>{bar.label}</span>
              ))}
            </div>
          </div>

          <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) dashed var(--border)' }}>
            <div className="flex flex-col gap-3">
              <div className="tc-label">Theo danh mục</div>
              {categories.length === 0 && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có dữ liệu.</p>}
              {categories.map((cat) => (
                <div key={cat.name} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2" style={{ fontSize: 'var(--fs-sm)' }}>
                    <Icon name={CATEGORY_ICON_BY_NAME[cat.name] ?? 'wrench'} size={15} style={{ color: 'var(--text-muted)' }} />
                    <span style={{ flex: 1, minWidth: 0, color: 'var(--text-body)' }}>{cat.name}</span>
                    <span className="tc-num" style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>{cat.count}</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 'var(--r-pill)', background: 'var(--teal-50)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${(cat.count / maxCategoryCount) * 100}%`, background: 'var(--teal-500)' }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-3">
              <div className="tc-label">Chỉ số nhanh</div>
              <div className="grid grid-cols-2 gap-3">
                {kpis.map((kpi) => (
                  <div key={kpi.label} style={{ background: 'var(--bg-sunken)', borderRadius: 'var(--r-md)', padding: 'var(--sp-3) var(--sp-4)' }}>
                    <div className="tc-num" style={{ fontSize: 'var(--fs-h3)', fontWeight: 800, color: 'var(--text-title)' }}>{kpi.value}</div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-body)' }}>{kpi.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Card>
    </section>
  )
}

/** Man Tong quan cua Poster - tai goi getMyTasks() that, chon 1 viec ASSIGNED can xu ly som nhat (uu tien needsPosterAction, roi gio hen gan nhat) de lam the noi bat. */
function PosterOverview() {
  const navigate = useNavigate()
  const [tasks, setTasks] = useState<TaskResponse[] | null>(null)
  const [overview, setOverview] = useState<OverviewSummary | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    getMyTasks()
      .then(setTasks)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được việc của bạn.'))
    getOverviewSummary()
      .then(setOverview)
      .catch((error) => {
        if (!(error instanceof ApiError)) {
          setLoadError('Không tải được dữ liệu tổng hợp.')
        }
      })
  }, [])

  const assignedTasks = useMemo(() => (tasks ?? []).filter((task) => task.status === 'ASSIGNED'), [tasks])

  // "Viec da giao sap toi" - viec ASSIGNED co ngay gio gan nhat (yeu cau nguoi dung 2026-10-18,
  // bo uu tien "can xu ly" truoc do - chi thuan tuy theo scheduledAt tang dan).
  const highlight = useMemo(() => {
    const sorted = [...assignedTasks].sort((a, b) => {
      const aTime = a.scheduledAt ? new Date(a.scheduledAt).getTime() : Infinity
      const bTime = b.scheduledAt ? new Date(b.scheduledAt).getTime() : Infinity
      return aTime - bTime
    })
    return sorted[0] ?? null
  }, [assignedTasks])

  const highlightStep = highlight ? lifecycleStepFor(highlight.status) : null

  // Toi da 3 dong, uu tien viec CU NHAT (createdAt tang dan) khi co nhieu hon 3 - yeu cau nguoi
  // dung 2026-10-18, tranh khoi "Can ban xu ly" dai qua trang.
  const needsActionTasks = useMemo(
    () => [...(tasks ?? [])]
      .filter(posterNeedsAction)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(0, 3),
    [tasks],
  )
  const actionRows = useMemo<ActionRowData[]>(() => needsActionTasks.map((task) => {
    const summary = needsActionSummary(task)
    return {
      key: task.id,
      tone: summary.tone,
      icon: summary.icon,
      title: task.title,
      text: summary.message,
      meta: task.categoryName,
      onClick: () => navigate(`/viec-cua-toi/${task.id}`),
    }
  }), [needsActionTasks, navigate])

  const totalDone = useMemo(
    () => (tasks ?? []).filter((task) => task.status === 'COMPLETED' || task.status === 'CLOSED').length,
    [tasks],
  )

  // "Da chi nam nay" (card tien thu 3) - CHI tinh tu finalAmount/budgetAmount cua cac task
  // THAT da COMPLETED/CLOSED trong nam hien tai (finalAmount = gia chot + chi phi phat sinh da
  // duyet, chinh la so tien Poster tra - gom phi nen tang, khop addendum 01-domain-glossary.md
  // "CLOSED co transition that"), KHONG phai so bia - module Payment chua co endpoint tong hop
  // rieng nhung du lieu nay da co san tren TaskResponse tu getMyTasks().
  const currentYear = new Date().getFullYear()
  const spentThisYear = useMemo(() => {
    const doneThisYear = (tasks ?? []).filter((task) =>
      (task.status === 'COMPLETED' || task.status === 'CLOSED') && new Date(task.updatedAt).getFullYear() === currentYear)
    return {
      amount: doneThisYear.reduce((sum, task) => sum + (task.finalAmount ?? task.budgetAmount ?? 0), 0),
      count: doneThisYear.length,
    }
  }, [tasks, currentYear])
  const monthlyBars = useMemo(
    () => buildMonthlyBars((tasks ?? []).map((task) => ({
      createdAt: task.createdAt,
      isDone: task.status === 'COMPLETED' || task.status === 'CLOSED',
    }))),
    [tasks],
  )
  const categoryStats = useMemo<CategoryStat[]>(() => {
    const counts = new Map<string, number>()
    for (const task of tasks ?? []) counts.set(task.categoryName, (counts.get(task.categoryName) ?? 0) + 1)
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  }, [tasks])
  const completionRate = tasks && tasks.length > 0 ? `${Math.round((totalDone / tasks.length) * 100)}%` : '—'
  const posterKpis: KpiStat[] = [
    { label: 'Việc đã đăng', value: String(tasks?.length ?? 0) },
    { label: 'Đang chạy', value: String(assignedTasks.length) },
    { label: 'Hoàn tất', value: String(totalDone) },
    { label: 'Tỷ lệ hoàn tất', value: completionRate },
  ]

  const rehireList = useMemo(() => {
    const counts = new Map<string, number>()
    for (const task of tasks ?? []) {
      if ((task.status === 'COMPLETED' || task.status === 'CLOSED') && task.taskerName) {
        counts.set(task.taskerName, (counts.get(task.taskerName) ?? 0) + 1)
      }
    }
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 3)
  }, [tasks])

  return (
    <div className="grid gap-6 items-start" style={{ gridTemplateColumns: '1.8fr 1fr' }}>
      <div className="flex flex-col gap-5">
        {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
          <Card tone="money" padding="var(--sp-5)">
            <div className="tc-label">Tiền đang tạm giữ</div>
            <div className="tc-num" style={{ fontSize: 'var(--fs-h1)', fontWeight: 800, color: 'var(--amber-700)', marginTop: 4 }}>
              {overview ? `${overview.heldAsPoster.toLocaleString('vi-VN')} đ` : '—'}
            </div>
            <div className="mt-2">{assignedTasks.length > 0 && <StatusPill status="HELD" size="sm" />}</div>
          </Card>
          <Card padding="var(--sp-5)">
            <div className="tc-label">Đã giải ngân</div>
            <div className="tc-num" style={{ fontSize: 'var(--fs-h1)', fontWeight: 800, color: 'var(--text-title)', marginTop: 4 }}>
              {overview ? `${overview.releasedAsPoster.toLocaleString('vi-VN')} đ` : '—'}
            </div>
          </Card>
          <Card padding="var(--sp-5)">
            <div className="tc-label">Đã chi năm {currentYear}</div>
            <div className="tc-num" style={{ fontSize: 'var(--fs-amount)', fontWeight: 800, color: 'var(--text-title)', marginTop: 4 }}>
              {spentThisYear.count > 0 ? `${spentThisYear.amount.toLocaleString('vi-VN')} đ` : '—'}
            </div>
            {spentThisYear.count > 0 && (
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                {spentThisYear.count} việc đã giải ngân · đã gồm phí nền tảng
              </div>
            )}
          </Card>
        </div>

        <NeedsActionSection rows={actionRows} loaded={tasks !== null} jobsHref="/viec-cua-toi" />

        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 style={{ fontSize: 'var(--fs-h3)' }}>Việc đã giao sắp tới</h2>
            <Button variant="ghost" size="sm" iconAfter="arrow-right" onClick={() => navigate('/viec-cua-toi')}>
              Xem cả {assignedTasks.length} việc đang chạy
            </Button>
          </div>
          {/* Bo cuc the giong het TaskRow cua MyTasksPage.tsx "Viec cua toi" (yeu cau nguoi dung
              2026-10-18) - badge trang thai (khong con badge danh muc), dong meta gop danh
              muc/gio hen/tasker bang icon, MoneyAmount + chevron goc phai, LifecycleTracker,
              chi 1 nut "Nhan {tasker}" o footer (dung nguyen dieu kien winningApplicationId cua
              TaskRow cho trang thai ASSIGNED). */}
          {highlight && (
            <Card
              interactive
              onClick={() => navigate(`/viec-cua-toi/${highlight.id}`)}
              padding="var(--sp-4) var(--sp-5)"
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}
            >
              <div className="flex gap-4 items-start">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Badge tone={TASK_STATUS_TONE[highlight.status]}>{TASK_STATUS_LABEL[highlight.status]}</Badge>
                  <strong style={{ display: 'block', marginTop: 6, fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.35 }}>
                    {highlight.title}
                  </strong>
                  <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    <span className="flex items-center gap-1"><Icon name={CATEGORY_ICON_BY_NAME[highlight.categoryName] ?? 'wrench'} size={15} />{highlight.categoryName}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <Icon name="clock" size={15} />
                      {highlight.scheduledAt ? formatWeekdayTime(highlight.scheduledAt) : 'Chưa xác định'}
                    </span>
                    {highlight.taskerName != null && (
                      <>
                        <span>·</span>
                        <span className="flex items-center gap-1"><Icon name="user" size={15} />{highlight.taskerName}</span>
                      </>
                    )}
                  </div>
                </div>
                <div style={{ flex: '0 0 auto' }}>
                  {highlight.finalAmount != null
                    ? <MoneyAmount value={highlight.finalAmount} size="md" label="Chi phí đã chốt" style={{ alignItems: 'flex-end' }} />
                    : highlight.budgetAmount != null
                      ? <MoneyAmount value={highlight.budgetAmount} size="md" label="Ngân sách ban đầu" style={{ alignItems: 'flex-end' }} />
                      : (
                          <div className="flex flex-col" style={{ alignItems: 'flex-end' }}>
                            <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>Ngân sách</span>
                            <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Thoả thuận</span>
                          </div>
                        )}
                </div>
                <Icon name="chevron-right" size={20} style={{ alignSelf: 'center', flexShrink: 0, color: 'var(--text-faint)' }} />
              </div>

              {highlightStep != null && (
                <div style={{ overflowX: 'auto' }}>
                  <LifecycleTracker current={highlightStep} style={{ minWidth: 420 }} />
                </div>
              )}

              {highlight.winningApplicationId && (
                <div
                  className="flex items-center gap-3"
                  style={{ paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
                  onClick={(event) => event.stopPropagation()}
                >
                  <Button
                    variant="secondary" size="sm" icon="message-square"
                    onClick={() => navigate(`/tin-nhan/${highlight.winningApplicationId}`)}
                  >
                    Nhắn {highlight.taskerName ?? 'tasker'}
                  </Button>
                </div>
              )}
            </Card>
          )}
          {!highlight && tasks !== null && (
            <EmptyState icon="hard-hat" title="Chưa có việc nào đang chạy">
              Khi bạn chọn Tasker cho một việc, việc đó sẽ hiện ở đây để bạn theo dõi.
            </EmptyState>
          )}
        </div>

        <StatsSection
          doneLabel="Việc hoàn tất (6 tháng qua)"
          doneTotal={monthlyBars.reduce((sum, bar) => sum + bar.done, 0)}
          activeTotal={monthlyBars.reduce((sum, bar) => sum + bar.active, 0)}
          bars={monthlyBars}
          categories={categoryStats}
          kpis={posterKpis}
        />
      </div>

      <div className="flex flex-col gap-5">
        <Card tone="brand" padding="var(--sp-5)">
          <div className="flex flex-col gap-3">
            <h3>Đăng việc mới</h3>
            <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              Viết mô tả bằng lời của bạn. Không cần chọn danh mục trước — AI gợi ý, bạn sửa được.
            </p>
            <Button block icon="file-plus-2" onClick={() => navigate('/dang-viec')}>Bắt đầu đăng việc</Button>
          </div>
        </Card>

        <OverviewNotificationsCard />

        <Card padding="var(--sp-5)">
          <div className="tc-label mb-2">Tasker bạn đã thuê</div>
          {rehireList.length > 0 && rehireList.map((entry) => (
            <div key={entry.name} className="flex items-center gap-3 py-2">
              <div className="flex-1" style={{ minWidth: 0 }}>
                <strong style={{ fontSize: 'var(--fs-sm)' }}>{entry.name}</strong>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{entry.count} việc đã hoàn tất cùng bạn</div>
              </div>
              <Button variant="secondary" size="sm" icon="rotate-ccw" disabled title="Chưa hỗ trợ mời lại trực tiếp từ đây">
                Mời lại
              </Button>
            </div>
          ))}
          {rehireList.length === 0 && tasks !== null && (
            <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Chưa có việc nào hoàn tất để gợi ý mời lại.
            </p>
          )}
        </Card>
      </div>
    </div>
  )
}

/** Man Tong quan cua Tasker - tai goi getMyApplications()/browseOpenTasks() that. Nhac KYC ngay dau trang (dung chung useTaskerEligibility() voi TaskerFeedPage/TaskerJobDetailPage), chon 1 don da nhan viec (hasBooking, taskStatus ASSIGNED) gan gio hen nhat lam the noi bat, va goi y 2 viec moi tu feed thuc. */
function TaskerOverview() {
  const navigate = useNavigate()
  const { ready, kycStatus } = useTaskerEligibility()
  const [applications, setApplications] = useState<MyApplicationResponse[] | null>(null)
  const [overview, setOverview] = useState<OverviewSummary | null>(null)
  const [earnings, setEarnings] = useState<EarningLedgerEntry[] | null>(null)
  const [feed, setFeed] = useState<TaskFeedItemResponse[] | null>(null)
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    getMyApplications()
      .then(setApplications)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được việc của bạn.'))
    getOverviewSummary()
      .then(setOverview)
      .catch((error) => {
        if (!(error instanceof ApiError)) {
          setLoadError('Không tải được dữ liệu tổng hợp.')
        }
      })
    getMyEarnings().then(setEarnings).catch(() => {})
    browseOpenTasks().then(setFeed).catch(() => {})
    getSystemParameters().then((params) => setPlatformFeeRate(params.platformFeeRate)).catch(() => {})
  }, [])

  // Khop ThuNhapPage.tsx: "thu nhap thang" = tong cac dong so thu nhap phat sinh trong thang
  // hien tai (theo createdAt), khong phai tong luy ke toan bo lich su - yeu cau nguoi dung 2026-10-22.
  const now = new Date()
  const monthlyEarnings = useMemo(
    () => (earnings ?? []).filter((r) => { const d = new Date(r.createdAt); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() }),
    [earnings],
  )
  const monthlyEarningsTotal = monthlyEarnings.reduce((sum, r) => sum + r.amount, 0)
  // earnings[].amount la so tien THUC NHAN (da tru phi, xem EarningLedgerEntry/PaymentFacade) -
  // suy nguoc tong phi da tru tu platformFeeRate de hien "da tru phi xx" nhu mockup, vi API chua
  // tra rieng truong fee.
  const monthlyFeeTotal = platformFeeRate != null && platformFeeRate < 1
    ? Math.round(monthlyEarningsTotal * platformFeeRate / (1 - platformFeeRate))
    : null
  const todayShort = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })

  const activeApplications = useMemo(
    () => (applications ?? []).filter((app) => app.hasBooking && app.taskStatus === 'ASSIGNED'),
    [applications],
  )

  const highlight = useMemo(() => {
    const sorted = [...activeApplications].sort((a, b) => {
      const aTime = a.taskScheduledAt ? new Date(a.taskScheduledAt).getTime() : Infinity
      const bTime = b.taskScheduledAt ? new Date(b.taskScheduledAt).getTime() : Infinity
      return aTime - bTime
    })
    return sorted[0] ?? null
  }, [activeApplications])

  const completedCount = useMemo(
    () => (applications ?? []).filter((app) => app.hasBooking && (app.taskStatus === 'COMPLETED' || app.taskStatus === 'CLOSED')).length,
    [applications],
  )

  const highlightStep = highlight ? applicationLifecycleStep(highlight) : null
  const highlightPayoutBase = highlight ? (highlight.agreedPriceAmount ?? highlight.taskBudgetAmount) : null

  // Toi da 3 dong, uu tien yeu cau CU NHAT (theo moc THAT no phat sinh - timeChangedAt/
  // pendingProposalAt, khong phai createdAt cua ca don ung tuyen) khi co nhieu hon 3 - yeu cau
  // nguoi dung 2026-10-18, tranh khoi "Can ban xu ly" dai qua trang.
  const needsActionApps = useMemo(() => {
    const isTimeChange = (app: MyApplicationResponse) =>
      (app.status === 'TIME_CHANGED_NEEDS_RECONFIRM' || app.status === 'NEEDS_RECONFIRM') && app.taskStatus === 'OPEN'
    const triggeredAt = (app: MyApplicationResponse) =>
      isTimeChange(app) ? (app.timeChangedAt ?? app.createdAt) : (app.pendingProposalAt ?? app.createdAt)
    return (applications ?? [])
      .filter((app) => isTimeChange(app) || (app.pendingProposalAmount != null && app.pendingProposalProposedBy === 'POSTER'))
      .sort((a, b) => new Date(triggeredAt(a)).getTime() - new Date(triggeredAt(b)).getTime())
      .slice(0, 3)
  }, [applications])

  const actionRows = useMemo<ActionRowData[]>(() => needsActionApps.map((app) => {
    const isTimeChange = (app.status === 'TIME_CHANGED_NEEDS_RECONFIRM' || app.status === 'NEEDS_RECONFIRM') && app.taskStatus === 'OPEN'
    return {
      key: app.applicationId,
      tone: isTimeChange ? 'warning' : 'money',
      icon: isTimeChange ? 'calendar-clock' : 'hand-coins',
      title: app.taskTitle,
      text: isTimeChange
        ? `Người đăng việc đổi giờ hẹn sang ${app.taskScheduledAt ? formatWeekdayTime(app.taskScheduledAt) : 'giờ chưa xác định'}.`
        : `Người đăng việc vừa đề xuất giá mới ${formatBudget(app.pendingProposalAmount)} cho việc này.`,
      meta: app.categoryName,
      onClick: () => navigate(`/tim-viec/${app.taskId}`, { state: { applicationId: app.applicationId } }),
    }
  }), [needsActionApps, navigate])

  const bookedApplications = useMemo(() => (applications ?? []).filter((app) => app.hasBooking), [applications])
  const monthlyBars = useMemo(
    () => buildMonthlyBars(bookedApplications.map((app) => ({
      createdAt: app.createdAt,
      isDone: app.taskStatus === 'COMPLETED' || app.taskStatus === 'CLOSED',
    }))),
    [bookedApplications],
  )
  const categoryStats = useMemo<CategoryStat[]>(() => {
    const counts = new Map<string, number>()
    for (const app of bookedApplications) counts.set(app.categoryName, (counts.get(app.categoryName) ?? 0) + 1)
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  }, [bookedApplications])
  const completionRate = bookedApplications.length > 0 ? `${Math.round((completedCount / bookedApplications.length) * 100)}%` : '—'
  const taskerKpis: KpiStat[] = [
    { label: 'Việc đã nhận', value: String(bookedApplications.length) },
    { label: 'Đang chạy', value: String(activeApplications.length) },
    { label: 'Hoàn tất', value: String(completedCount) },
    { label: 'Tỷ lệ hoàn tất', value: completionRate },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PlatformFeeObligationBanner />
      {ready && kycStatus !== 'VERIFIED' && (
        <KycStatus
          state={toKycStatusState(kycStatus)}
          reason={
            kycStatus === 'VERIFYING'
              ? 'Hồ sơ của bạn đang chờ duyệt (thường trong 24 giờ). Bạn chưa thể ứng tuyển việc cho tới khi được duyệt.'
              : kycStatus === 'REJECTED'
                ? 'Hồ sơ xác minh danh tính bị từ chối. Nộp lại để có thể ứng tuyển việc.'
                : 'Bạn cần xác minh danh tính (KYC) trước khi ứng tuyển việc.'
          }
          action={
            <Button size="sm" variant="secondary" onClick={() => navigate('/xac-thuc-danh-tinh')}>
              {kycStatus === 'VERIFYING' || kycStatus === 'REJECTED' ? 'Xem hồ sơ xác minh' : 'Đến xác minh'}
            </Button>
          }
        />
      )}

      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div className="grid gap-6 items-start" style={{ gridTemplateColumns: '1.8fr 1fr' }}>
        <div className="flex flex-col gap-5">
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
            <Card tone="money" padding="var(--sp-6)">
              <div className="tc-label">Đang tạm giữ cho bạn</div>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h2)', fontWeight: 800, color: 'var(--amber-700)', marginTop: 4 }}>
                {overview ? `${overview.heldAsTasker.toLocaleString('vi-VN')} đ` : '—'}
              </div>
              {applications && (
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 'var(--sp-3)' }}>
                  {activeApplications.length} việc đã nhận. Về ví khi người đăng nghiệm thu
                  {platformFeeRate != null ? `, sau phí ${Math.round(platformFeeRate * 100)}%.` : '.'}
                </div>
              )}
            </Card>
            <Card padding="var(--sp-6)">
              <div className="tc-label">{`Thu nhập tháng ${now.getMonth() + 1}`}</div>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h2)', fontWeight: 800, color: 'var(--text-title)', marginTop: 4 }}>
                {earnings ? formatVnd(monthlyEarningsTotal) : '—'}
              </div>
              {earnings && (
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 'var(--sp-3)' }}>
                  {monthlyEarnings.length} việc đến {todayShort}
                  {monthlyFeeTotal != null ? ` · đã trừ phí ${formatVnd(monthlyFeeTotal)}` : ''}
                </div>
              )}
            </Card>
          </div>

          <NeedsActionSection rows={actionRows} loaded={applications !== null} jobsHref="/viec-cua-toi" />

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>Việc đã nhận sắp tới</h2>
              <Button variant="ghost" size="sm" iconAfter="arrow-right" onClick={() => navigate('/viec-cua-toi')}>
                Xem cả {activeApplications.length} việc đã nhận
              </Button>
            </div>
            {/* Bo cuc the giong het ApplicationRow cua TaskerJobsPage.tsx "Viec cua toi" (yeu
                cau nguoi dung 2026-10-18) - badge trang thai that (applicationStatusBadge),
                dong meta gop danh muc/gio hen/nguoi dang/khoang cach bang icon, MoneyAmount +
                chevron goc phai, LifecycleTracker, dong "Loi nhan cua ban" neu co, 2 nut footer
                (Nhan nguoi dang + Xem giao dich, dung nguyen dieu kien/nhan cua ApplicationRow). */}
            {highlight && (() => {
              const highlightBadge = applicationStatusBadge(highlight)
              return (
                <Card
                  interactive
                  onClick={() => navigate(`/tim-viec/${highlight.taskId}`, { state: { applicationId: highlight.applicationId } })}
                  padding="var(--sp-4) var(--sp-5)"
                  style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}
                >
                  <div className="flex gap-4 items-start">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {highlightBadge && <Badge tone={highlightBadge.tone}>{highlightBadge.label}</Badge>}
                      <strong style={{ display: 'block', marginTop: 6, fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.35 }}>
                        {highlight.taskTitle}
                      </strong>
                      <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                        <span className="flex items-center gap-1"><Icon name={CATEGORY_ICON_BY_NAME[highlight.categoryName] ?? 'wrench'} size={15} />{highlight.categoryName}</span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Icon name="clock" size={15} />
                          {highlight.taskScheduledAt ? formatWeekdayTime(highlight.taskScheduledAt) : 'Thời gian thoả thuận'}
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1"><Icon name="user" size={15} />{highlight.posterName ?? 'Người đăng việc'}</span>
                        {highlight.distanceKm != null && (
                          <>
                            <span>·</span>
                            <span className="flex items-center gap-1">
                              <Icon name="map-pin" size={15} />
                              Cách {formatDistance(highlight.distanceKm)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div style={{ flex: '0 0 auto' }}>
                      {highlightPayoutBase != null
                        ? (platformFeeRate != null
                            ? (
                                <MoneyAmount
                                  value={highlightPayoutBase * (1 - platformFeeRate)}
                                  size="md" tone="money" label="Bạn nhận được"
                                  style={{ alignItems: 'flex-end' }}
                                />
                              )
                            : <MoneyAmount value={highlightPayoutBase} size="md" label="Ngân sách" style={{ alignItems: 'flex-end' }} />)
                        : (
                            <div className="flex flex-col" style={{ alignItems: 'flex-end' }}>
                              <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>Bạn nhận được</span>
                              <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Chưa chốt giá</span>
                            </div>
                          )}
                    </div>
                    <Icon name="chevron-right" size={20} style={{ alignSelf: 'center', flexShrink: 0, color: 'var(--text-faint)' }} />
                  </div>

                  {highlightStep != null && (
                    <div style={{ overflowX: 'auto' }}>
                      <LifecycleTracker current={highlightStep} style={{ minWidth: 420 }} />
                    </div>
                  )}

                  {highlight.message && (
                    <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                      Lời nhắn của bạn: <span style={{ color: 'var(--text-body)' }}>{highlight.message}</span>
                    </div>
                  )}

                  <div
                    className="flex items-center gap-3"
                    style={{ paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Button
                      variant="secondary" size="sm" icon="message-square"
                      onClick={() => navigate(`/tin-nhan/${highlight.applicationId}`, { state: { counterpartName: highlight.posterName } })}
                    >
                      Nhắn người đăng
                    </Button>
                    <div style={{ marginLeft: 'auto' }} />
                    <Button variant="ghost" size="sm" icon="receipt-text" disabled title="Ví chưa khả dụng">Xem giao dịch</Button>
                  </div>
                </Card>
              )
            })()}
            {!highlight && applications !== null && (
              <EmptyState icon="hard-hat" title="Bạn chưa có việc đang nhận">
                Khi một việc được giao cho bạn, việc đó sẽ hiện ở đây.
              </EmptyState>
            )}
          </div>

          <StatsSection
            doneLabel="Việc hoàn tất (6 tháng qua)"
            doneTotal={monthlyBars.reduce((sum, bar) => sum + bar.done, 0)}
            activeTotal={monthlyBars.reduce((sum, bar) => sum + bar.active, 0)}
            bars={monthlyBars}
            categories={categoryStats}
            kpis={taskerKpis}
          />

          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 style={{ fontSize: 'var(--fs-h3)' }}>Việc mới phù hợp với bạn</h2>
              <Button variant="ghost" size="sm" iconAfter="arrow-right" onClick={() => navigate('/tim-viec')}>Xem tất cả</Button>
            </div>
            {feed && feed.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {feed.slice(0, 2).map((job) => (
                  <TaskCard
                    key={job.id}
                    title={job.title}
                    category={job.categoryName}
                    budget={job.budgetAmount ?? undefined}
                    distanceKm={job.distanceKm != null ? Math.round(job.distanceKm * 10) / 10 : undefined}
                    when={job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thời gian thoả thuận'}
                    onClick={() => navigate(`/tim-viec/${job.id}`)}
                  />
                ))}
              </div>
            )}
            {feed && feed.length === 0 && (
              <EmptyState icon="search" title="Chưa có việc mới gần bạn">Quay lại sau hoặc mở rộng tìm kiếm trong trang Tìm việc.</EmptyState>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5">
          {ready && kycStatus === 'VERIFIED' && (
            <KycStatus
              state="approved"
              reason="Danh tính của bạn đã được xác minh."
              action={<Button size="sm" variant="secondary" onClick={() => navigate('/xac-thuc-danh-tinh')}>Xem hồ sơ xác minh</Button>}
            />
          )}
          <OverviewNotificationsCard />
        </div>
      </div>
    </div>
  )
}

/**
 * Man Tong quan sau dang nhap - rẽ nhánh theo activeRole (Poster/Tasker đều có màn thật, không
 * còn man "coming soon" cho Tasker nhu ban truoc). Vai tro Admin dung app rieng
 * (task-connect-admin), khong co man Tong quan trong app nay.
 */
export function OverviewPage() {
  const activeRole = useAuthStore((state) => state.activeRole)

  return (
    <AppShell navValue="overview" title="Chào bạn, đây là tình hình việc của bạn" subtitle="Cập nhật theo thời gian thực">
      {activeRole === 'poster' ? <PosterOverview /> : activeRole === 'tasker' ? <TaskerOverview /> : (
        <EmptyState icon="gauge" title="Chưa có màn Tổng quan cho vai trò này">
          Chuyển vai trò ở thanh trên để xem Tổng quan của Poster hoặc Tasker.
        </EmptyState>
      )}
    </AppShell>
  )
}

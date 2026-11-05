import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { LifecycleTracker } from '@ds/components/marketplace/LifecycleTracker'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../components/AppShell.tsx'
import { DialogViewport } from '../components/DialogViewport.tsx'
import { ImageLightbox } from '../components/ImageLightbox.tsx'
import {
  approveExtraCostBatch,
  getExtraCostSummary,
  getMyTasks,
  rejectExtraCostBatch,
  topUpExtraCostEscrow,
  withdrawExtraCostBatch,
} from '../api/tasks.ts'
import type { ExtraCostMoneySummaryResponse, TaskResponse, TaskStatus } from '../api/tasks.ts'
import { ApiError } from '../api/client.ts'
import { posterNeedsAction } from '../features/tasks/needsAction.ts'
import { useToastStore } from '../stores/useToastStore.ts'
import { LOCATION_TYPE_LABELS } from '../utils/locationType.ts'
import { SUPPLIES_STATUS_LABELS } from '../utils/suppliesStatus.ts'
import { useImageLightbox } from '../utils/useImageLightbox.ts'
import { useLockBodyScroll } from '../utils/useLockBodyScroll.ts'
import { CancelTaskDialog } from '../features/tasks/components/CancelTaskDialog.tsx'
import { EditTaskDialog } from '../features/tasks/components/EditTaskDialog.tsx'
import { ExtraCostBreakdownCard } from '../features/tasks/components/ExtraCostBreakdownCard.tsx'

// Task con sua/huy duoc theo UC07 - khop POSTER_EDITABLE_STATUSES ben BE (TaskService.java).
// Export vi TaskDetailPage.tsx (trang "Chi tiet cong viec" moi) dung lai de quyet dinh hien
// nut Sua/Huy o header.
export function isPosterEditable(status: TaskStatus): boolean {
  return status === 'OPEN' || status === 'PENDING_REVIEW'
}

// Nhan rieng cho TaskStatus (khac vocabulary cua StatusPill - component do chi danh cho
// trang thai booking/thanh toan, xem StatusPill.jsx "Never invent labels outside this map").
// Export de TaskDetailPage.tsx dung lai, tranh dinh nghia lan thu 2 cho cung 1 enum.
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  PENDING_REVIEW: 'Chờ duyệt',
  OPEN: 'Đang ghép việc',
  ASSIGNED: 'Đã giao việc',
  COMPLETED: 'Hoàn tất',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
  REJECTED: 'Bị admin từ chối',
}
export const TASK_STATUS_TONE: Record<TaskStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  PENDING_REVIEW: 'warning',
  OPEN: 'success',
  ASSIGNED: 'info',
  COMPLETED: 'success',
  CLOSED: 'neutral',
  CANCELLED: 'neutral',
  REJECTED: 'danger',
}

// Icon Lucide theo ten hien thi cua 5 nhom dich vu dien-nuoc co dinh (xem CLAUDE.md "Pham vi la
// 5 nhom dich vu dien-nuoc") - chi de trang tri truoc nhan danh muc o the "Viec cua toi"
// (2026-10-06, yeu cau nguoi dung), cung bo icon da dung o CATEGORY_ICON (TaskerSkillsPage.tsx)
// nhung doi key sang categoryName vi TaskResponse khong co category code.
export const CATEGORY_ICON_BY_NAME: Record<string, string> = {
  'Điện dân dụng': 'lightbulb',
  'Điện lạnh': 'snowflake',
  'Điện công nghiệp quy mô nhỏ': 'factory',
  'Cấp thoát nước': 'droplets',
  'Lắp đặt và bảo trì thiết bị nước': 'shower-head',
}

/**
 * Vi tri cua 1 cong viec trong vong doi 6 buoc chuan (LifecycleTracker, dung nguyen 6 nhan
 * trong Design System: Dang viec - Ghep viec - Tam giu - Dang thuc hien - Giai ngan - Danh gia).
 * Khong con buoc "Dat viec" rieng (bo 2026-10-06, yeu cau nguoi dung) - Poster "Chon nguoi nay"
 * chon phuong thuc thanh toan roi xac nhan la MOT hanh dong duy nhat, BookingFacadeImpl giu
 * tien escrow TRUOC KHI luu Booking trong cung 1 transaction (xem docs/PROGRESS-PAYMENT-MODULE.md).
 * Vi vay ASSIGNED nhay THANG qua "Tam giu" (tick xanh, khong dung lai o active/hoang) sang
 * "Dang thuc hien" lam buoc active - tai thoi diem Task chuyen ASSIGNED, tien da giu xong that
 * roi, khong co khoang cho nao de hien "Tam giu" la buoc dang dien ra. COMPLETED (2026-11-01, sua
 * lai theo yeu cau nguoi dung - truoc do nhay thang sang "Danh gia" lam nguoi xem khong thay duoc
 * buoc "Giai ngan" dang dien ra) giu "Giai ngan" lam buoc active, du giai ngan that da xong NGAY
 * khi Task chuyen COMPLETED, cung 1 transaction voi BookingFacadeImpl.confirmCompletion() (xem
 * docs/PROGRESS-BOOKING-MODULE.md 2026-10-07). CLOSED (that, tu 2026-10-14 - xem
 * TaskFacade.closeTask()/ReviewFacadeImpl.submit()) tra ve 6 (vuot chi so buoc cuoi 5) de
 * LifecycleTracker tu tinh moi buoc, ke ca "Danh gia", deu la "done" (tick xanh) - dung luc ca hai
 * ben da danh gia xong. null nghia la da roi khoi vong doi chuan (CANCELLED/REJECTED), khong hien
 * tracker cho 2 truong hop nay.
 */
export function lifecycleStepFor(status: TaskStatus): number | null {
  switch (status) {
    case 'PENDING_REVIEW': return 0
    case 'OPEN': return 1
    case 'ASSIGNED': return 3
    case 'COMPLETED': return 4
    case 'CLOSED': return 6
    default: return null
  }
}

// Viec nay co dang "can Poster xu ly" hay khong (2026-10-06, yeu cau nguoi dung) - dung chung cho
// tab "Can ban xu ly" va thong ke tuong ung o MyTasksPage. Logic that o features/tasks/needsAction.ts
// (dat ten posterNeedsAction) de AppShell.tsx dung chung duoc ma khong tao import vong
// (AppShell.tsx <-> MyTasksPage.tsx) - xem Javadoc day du o do.
const needsAction = posterNeedsAction

/** Viec da ket thuc khong con hoat dong (bi admin tu choi/da huy) - dung chung cho ca mau toi
 * cua TaskRow lan thu tu sap xep (day xuong cuoi) o tab "Tat ca" cua MyTasksPage, dong bo voi
 * isApplicationDimmed() ben TaskerJobsPage.tsx. */
function isTaskDimmed(task: TaskResponse): boolean {
  return task.status === 'REJECTED' || task.status === 'CANCELLED'
}

export interface TaskActionSummary {
  tone: 'warning' | 'money'
  icon: string
  message: string
}

/**
 * Tom tat 1 dong viec can Poster xu ly, hien ngay tren the cong viec - CHI goi khi
 * needsAction(task) da true. Rut gon lai thanh 1 hang duy nhat trong 1 Alert (2026-10-13, yeu
 * cau nguoi dung "don gian hon, chung 1 hang") - ban thu truoc tach tung muc rieng (tieu de +
 * mo ta, giong ApplicationRow ben TaskerJobsPage.tsx) bi danh gia ruom ra cho truong hop nay.
 * Chi dung du lieu dem co san tren TaskResponse (khong co ten/so tien ung vien cu the - quyet
 * dinh nguoi dung, tranh phai mo rong BE de lay chi tiet tung don). Export de OverviewPage.tsx
 * dung lai dung logic cho muc "Cần bạn xử lý" (2026-10-18, rebuild theo mockup moi).
 */
export function needsActionSummary(task: TaskResponse): TaskActionSummary {
  if (task.status === 'ASSIGNED') {
    return {
      tone: 'warning',
      icon: 'clipboard-check',
      message: 'Có việc cần bạn xác nhận hoàn tất hoặc duyệt chi phí phát sinh.',
    }
  }
  const parts: string[] = []
  if (task.pendingApplicantCount > 0) {
    parts.push(task.newApplicantCount > 0
      ? `${task.newApplicantCount} ứng viên mới (tổng ${task.pendingApplicantCount} đang chờ bạn duyệt)`
      : `${task.pendingApplicantCount} ứng viên đang chờ bạn duyệt`)
  }
  if (task.pendingPriceProposalCount > 0) {
    parts.push(`${task.pendingPriceProposalCount} ứng viên vừa đề xuất giá mới`)
  }
  return {
    tone: task.pendingApplicantCount === 0 && task.pendingPriceProposalCount > 0 ? 'money' : 'warning',
    icon: task.pendingApplicantCount > 0 ? 'user-plus' : 'hand-coins',
    message: `Có ${parts.join(', ')}.`,
  }
}

export function formatBudget(amount: number | null) {
  return amount != null ? `${amount.toLocaleString('vi-VN')} đ` : 'Thoả thuận'
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN')
}

/** "Thứ 5, 14:00" - dung cho danh sach Lich viec sap toi o rail phai. */
export function formatWeekdayTime(iso: string) {
  const date = new Date(iso)
  const weekday = date.toLocaleDateString('vi-VN', { weekday: 'long' })
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${time}`
}

interface TaskDetailDialogProps {
  task: TaskResponse
  onClose: () => void
}

/**
 * Xem chi tiet 1 cong viec da dang - dung lai du lieu da co san tu getMyTasks(), khong goi
 * rieng GET /tasks/{id}. Anh chi hien khi bam nut "Xem ảnh" (khong hien san thumbnail) - mo
 * ImageLightbox dang gallery, duyet qua lai bang next/prev, cham trang, hoac vuot trai/phai.
 * Khong con hien danh sach ung vien/"Tasker gợi ý" trong dialog nay nua - ca 2 da chuyen ra
 * ngoai TaskRow (nut "Ứng viên" + "Tasker gợi ý" o footer card danh sach, xem
 * TaskRow ben duoi) de Poster thao tac truc tiep tu danh sach thay vi phai mo modal nay truoc
 * (yeu cau nguoi dung). Export vi InboxPage.tsx dung lai dialog nay.
 */
export function TaskDetailDialog({ task, onClose }: TaskDetailDialogProps) {
  useLockBodyScroll(true)
  const navigate = useNavigate()
  const lightbox = useImageLightbox()
  const step = lifecycleStepFor(task.status)

  // Chi phi phat sinh (quyet dinh nguoi dung 2026-10-02) - tai qua winningApplicationId (chi co
  // gia tri khi task.status === ASSIGNED, xem Javadoc BE TaskResponse.winningApplicationId). Man
  // nay la goc nhin Poster co dinh (khac InboxPage.tsx phai tu tinh viewerRole tu kenh dang mo).
  const [extraCostSummary, setExtraCostSummary] = useState<ExtraCostMoneySummaryResponse | null>(null)
  const [extraCostActionBusyId, setExtraCostActionBusyId] = useState<string | null>(null)

  const refreshExtraCostSummary = () => {
    if (!task.winningApplicationId) { setExtraCostSummary(null); return }
    getExtraCostSummary(task.winningApplicationId).then(setExtraCostSummary).catch(() => setExtraCostSummary(null))
  }

  useEffect(refreshExtraCostSummary, [task.winningApplicationId])

  const runExtraCostAction = (batchId: string, action: Promise<ExtraCostMoneySummaryResponse>, failMessage: string) => {
    setExtraCostActionBusyId(batchId)
    action
      .then(setExtraCostSummary)
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : failMessage))
      .finally(() => setExtraCostActionBusyId(null))
  }

  return (
    <DialogViewport>
      <Dialog title={task.title} subtitle={task.categoryName} onClose={onClose} style={{ maxWidth: 640 }}>
        <div style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}>
          <div className="flex flex-col gap-4">
            <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>

            {task.status === 'REJECTED' && task.rejectionReason && (
              <Alert tone="danger" title="Lý do công việc bị từ chối">{task.rejectionReason}</Alert>
            )}

            {task.status === 'CANCELLED' && task.cancelReason && (
              <Alert tone="info" title="Lý do huỷ công việc">{task.cancelReason}</Alert>
            )}

            {step != null && (
              <div style={{ overflowX: 'auto', padding: 'var(--sp-2) 0' }}>
                <LifecycleTracker current={step} style={{ minWidth: 480 }} />
              </div>
            )}

            {task.imageUrls.length > 0 && (
              <Button
                variant="secondary" size="sm" icon="image"
                onClick={() => lightbox.open(task.imageUrls, 0)}
                style={{ alignSelf: 'flex-start' }}
              >
                Xem ảnh ({task.imageUrls.length})
              </Button>
            )}

            <p style={{ fontSize: 'var(--fs-body)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{task.description}</p>

            <DataRow label="Địa chỉ" value={task.addressText} />
            {task.locationType && <DataRow label="Loại địa điểm" value={LOCATION_TYPE_LABELS[task.locationType]} />}
            {task.arrivalNotes && <DataRow label="Lưu ý khi tới nơi" value={task.arrivalNotes} />}
            <DataRow label="Tình trạng vật tư" value={SUPPLIES_STATUS_LABELS[task.suppliesStatus]} />
            {task.suppliesNote && <DataRow label="Mô tả thêm về vật tư" value={task.suppliesNote} />}
            <DataRow
              label={task.finalAmount != null ? 'Chi phí đã chốt' : task.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'}
              value={task.finalAmount != null ? formatBudget(task.finalAmount) : formatBudget(task.budgetAmount)}
              numeric
            />
            <DataRow label="Thời gian mong muốn" value={task.scheduledAt ? formatDateTime(task.scheduledAt) : 'Chưa xác định'} />
            <DataRow label="Đăng lúc" value={formatDateTime(task.createdAt)} />

            {/* Luong "tra tien mat" (quyet dinh nguoi dung 2026-10-15) - ExtraCostBreakdownCard tu
                dieu chinh copy/an nut "Nap" theo paymentMethod (xem Javadoc component), nen hien
                cho ca 2 phuong thuc o day. */}
            {extraCostSummary && task.winningApplicationId && (
              <ExtraCostBreakdownCard
                summary={extraCostSummary}
                viewerRole="POSTER"
                topUpBusy={extraCostActionBusyId === 'top-up'}
                actionBusyBatchId={extraCostActionBusyId}
                onViewPendingInChat={() => { onClose(); navigate(`/tin-nhan/${task.winningApplicationId}`) }}
                onTopUp={() => {
                  // Khong dung runExtraCostAction() (chi toast roi dung yen) - phai dieu huong
                  // sang ThanhToanTamGiuPage.tsx de Poster thanh toan qua PayOS, cung mau voi
                  // PostAssignmentFlow.tsx/InboxPage.tsx (xem docs/PROGRESS-PAYMENT-MODULE.md
                  // Checkpoint 10).
                  setExtraCostActionBusyId('top-up')
                  topUpExtraCostEscrow(task.winningApplicationId!)
                    .then(() => { onClose(); navigate(`/viec-cua-toi/${task.id}/thanh-toan/${task.winningApplicationId}?topup=1`) })
                    .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Nạp thêm thất bại, thử lại sau.'))
                    .finally(() => setExtraCostActionBusyId(null))
                }}
                onApprove={(batchId) => runExtraCostAction(batchId, approveExtraCostBatch(task.winningApplicationId!, batchId), 'Thao tác thất bại, thử lại sau.')}
                onReject={(batchId) => runExtraCostAction(batchId, rejectExtraCostBatch(task.winningApplicationId!, batchId), 'Thao tác thất bại, thử lại sau.')}
                onWithdraw={(batchId) => runExtraCostAction(batchId, withdrawExtraCostBatch(task.winningApplicationId!, batchId), 'Thu hồi thất bại, thử lại sau.')}
              />
            )}
          </div>
        </div>
      </Dialog>

      {lightbox.viewerUrl && (
        <ImageLightbox
          url={lightbox.viewerUrl}
          zoom={lightbox.viewerZoom}
          rotation={lightbox.viewerRotation}
          onClose={lightbox.close}
          onZoomIn={lightbox.zoomIn}
          onZoomOut={lightbox.zoomOut}
          onRotate={lightbox.rotate}
          index={lightbox.index}
          total={lightbox.total}
          onNext={lightbox.next}
          onPrev={lightbox.prev}
          onGoTo={lightbox.goTo}
        />
      )}
    </DialogViewport>
  )
}

interface TaskRowProps {
  task: TaskResponse
  onEdit: () => void
  onCancel: () => void
}

/** Mot dong cong viec trong danh sach - phong theo bo cuc JobListRow (@ds) nhung tu ve rieng
 * vi JobListRow.status dung vocabulary cua StatusPill (booking/thanh toan), khong khop
 * TaskStatus that cua module Task - xem comment o TASK_STATUS_LABEL. Ca card la 1 nut bam
 * (Card interactive + onClick) dieu huong sang /viec-cua-toi/:taskId (TaskDetailPage.tsx),
 * thay cho nut "Chi tiet" rieng truoc day (yeu cau nguoi dung 2026-10-05, theo mau tham khao) -
 * chevron-right ben phai la dau hieu "bam de xem chi tiet". Vung nut hanh dong (Sua/Huy/Tasker
 * goi y/Nhan tin) chan noi bubble bang stopPropagation de khong vo tinh dieu huong khi bam nut.
 */
function TaskRow({ task, onEdit, onCancel }: TaskRowProps) {
  const navigate = useNavigate()
  const step = lifecycleStepFor(task.status)
  const showFooter = isPosterEditable(task.status) || task.status === 'OPEN' || task.status === 'ASSIGNED'
  const actionSummary = needsAction(task) ? needsActionSummary(task) : null

  return (
    <Card
      tone={isTaskDimmed(task) ? 'sunken' : 'plain'}
      interactive
      onClick={() => navigate(`/viec-cua-toi/${task.id}`)}
      padding="var(--sp-4) var(--sp-5)"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}
    >
      <div className="flex gap-4 items-start">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="flex items-center gap-2">
            <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
            {/* Dau hieu "co ung vien moi" ngay tren the, khong doi mo vao chi tiet moi thay
                (2026-10-10, yeu cau nguoi dung) - cung kieu pill voi unreadCount cua InboxPage.tsx
                de dong bo ngon ngu "co cai gi do moi/chua xem" xuyen suot app. Chi hien khi task
                con OPEN (task da ASSIGNED/dong khac khong con nhan ung tuyen moi nua). */}
            {task.status === 'OPEN' && task.newApplicantCount > 0 && (
              <span
                className="tc-num"
                title={`${task.newApplicantCount} ứng viên mới`}
                style={{
                  minWidth: 18, height: 18, padding: '0 5px', borderRadius: 'var(--r-pill)',
                  background: 'var(--brand)', color: 'var(--text-on-brand)', fontSize: 'var(--fs-xs)',
                  fontWeight: 'var(--fw-semibold)', display: 'inline-flex', alignItems: 'center',
                  justifyContent: 'center', flexShrink: 0,
                }}
              >
                {task.newApplicantCount > 9 ? '9+' : task.newApplicantCount}
              </span>
            )}
          </div>
          <strong style={{ display: 'block', marginTop: 6, fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.35 }}>
            {task.title}
          </strong>
          <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1"><Icon name={CATEGORY_ICON_BY_NAME[task.categoryName] ?? 'wrench'} size={15} />{task.categoryName}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Icon name="clock" size={15} />
              {task.scheduledAt ? formatWeekdayTime(task.scheduledAt) : 'Chưa xác định'}
            </span>
            {task.status === 'OPEN' && (task.pendingApplicantCount > 0 || task.inquiringApplicantCount > 0) && (
              <>
                <span>·</span>
                <span>
                  {[
                    task.pendingApplicantCount > 0 ? `${task.pendingApplicantCount} ứng tuyển` : null,
                    task.inquiringApplicantCount > 0 ? `${task.inquiringApplicantCount} hỏi thêm` : null,
                  ].filter(Boolean).join(' · ')}
                </span>
              </>
            )}
            {task.status !== 'OPEN' && task.taskerName != null && (
              <>
                <span>·</span>
                <span className="flex items-center gap-1"><Icon name="user" size={15} />{task.taskerName}</span>
              </>
            )}
          </div>
        </div>
        <div style={{ flex: '0 0 auto' }}>
          {task.finalAmount != null
            ? <MoneyAmount value={task.finalAmount} size="md" tone="money" label="Chi phí đã chốt" style={{ alignItems: 'flex-end' }} />
            : task.budgetAmount != null
              ? <MoneyAmount value={task.budgetAmount} size="md" tone="money" label="Ngân sách ban đầu" style={{ alignItems: 'flex-end' }} />
              : (
                  <div className="flex flex-col" style={{ alignItems: 'flex-end' }}>
                    <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>Ngân sách</span>
                    <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Thoả thuận</span>
                  </div>
                )}
        </div>
        <Icon name="chevron-right" size={20} style={{ alignSelf: 'center', flexShrink: 0, color: 'var(--text-faint)' }} />
      </div>

      {step != null && (
        <div style={{ overflowX: 'auto' }}>
          <LifecycleTracker current={step} style={{ minWidth: 420 }} />
        </div>
      )}

      {/* Thong bao "can xu ly" cua task nay, rut gon chung 1 hang (2026-10-13, yeu cau nguoi
          dung "don gian hon") - 1 Alert bo vien (doi tu dai phang nen tint 2026-10-10/2026-10-11),
          nhung CHI 1 dong van ban duy nhat thay vi tach tung muc rieng. Khong them nut hanh dong
          nao (ca the van la 1 nut bam dieu huong sang trang chi tiet). */}
      {actionSummary && (
        <Alert tone={actionSummary.tone} icon={actionSummary.icon}>
          {actionSummary.message}
        </Alert>
      )}

      {showFooter && (
        <div
          className="flex items-center gap-3"
          style={{ paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {isPosterEditable(task.status) && (
            <>
              <Button variant="secondary" size="sm" icon="pencil" onClick={onEdit}>Sửa</Button>
              <Button variant="danger" size="sm" icon="trash-2" onClick={onCancel}>Huỷ</Button>
            </>
          )}
          {task.status === 'OPEN' && (
            <Button
              variant="secondary" size="sm" icon="sparkles"
              onClick={() => navigate(`/goi-y-tasker/${task.id}`)}
              style={{ marginLeft: 'auto' }}
            >
              Tasker gợi ý
            </Button>
          )}
          {task.status === 'ASSIGNED' && task.winningApplicationId != null && (
            <Button
              variant="secondary" size="sm" icon="message-square"
              onClick={() => navigate(`/tin-nhan/${task.winningApplicationId}`, { state: { counterpartName: task.taskerName } })}
              style={{ marginLeft: 'auto' }}
            >
              Nhắn {task.taskerName ?? 'tasker'}
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}

type TaskTab = 'matching' | 'needsAction' | 'assigned' | 'done' | 'ended'
type EndedReason = 'all' | 'cancel' | 'admin'

/**
 * Viec cua toi (UC06 toi gian, phan xem) - tong quan + danh sach cong viec da dang cua
 * Poster, theo bo cuc tham khao poster/JobsScreen.jsx (Design System), lam lai theo mau
 * "Viec cua toi" ngay 2026-10-05: 3 o thong ke bam duoc (nhay tab) + 5 tab (Dang ghep viec/Can
 * ban xu ly/Da giao/Da xong/Huy & tu choi, tab cuoi co chip loc ly do) va "Lich viec sap toi"
 * deu la DU LIEU THAT, tu chinh GET /tasks/mine da co (khong can API moi). "Tien cua ban
 * trong tuan" la BAN XEM TRUOC GIAO DIEN, chua co du lieu that vi module Payment chua tra
 * ve duoc so tam giu/giai ngan tong hop theo tuan - ghi ro trong UI, khong am tham gia vo
 * da hoat dong (cung nguyen tac da ap dung o PostTaskPage.tsx). Nut "Chi tiet" o moi dong
 * dieu huong sang trang /viec-cua-toi/:taskId (TaskDetailPage.tsx) thay vi mo dialog - xem
 * TaskRow. Da co UC07 (sua/huy, xem nut "Sửa"/"Huỷ việc" tren TaskRow +
 * EditTaskDialog/CancelTaskDialog) - chua co UC08 (lich su chuyen trang thai chi tiet), xem
 * docs/PROGRESS-TASK-POSTER-MODULE.md. Chi role TASK_POSTER vao duoc (RoleGuard o App.tsx).
 */
export function MyTasksPage() {
  const navigate = useNavigate()
  const [tasks, setTasks] = useState<TaskResponse[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [editTask, setEditTask] = useState<TaskResponse | null>(null)
  const [cancelTarget, setCancelTarget] = useState<TaskResponse | null>(null)
  const [tab, setTab] = useState<TaskTab>('needsAction')
  const [endedReason, setEndedReason] = useState<EndedReason>('all')
  const [q, setQ] = useState('')

  const refresh = () => {
    getMyTasks()
      .then(setTasks)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách công việc.'))
  }

  useEffect(refresh, [])

  // "Dang ghep viec" - Task con OPEN, dang tim Tasker, chua chot/chua assign (khop buoc "Ghep
  // viec" cua LifecycleTracker). Doi ten tu "Dang mo" 2026-10-06, filter giu nguyen.
  const matchingCount = tasks?.filter((t) => t.status === 'OPEN').length ?? 0
  const needsActionCount = tasks?.filter(needsAction).length ?? 0
  // "Da giao" - Task da ASSIGNED (da chon Tasker, da tam giu tien). Doi ten tu "Dang chay"
  // 2026-10-06, filter giu nguyen.
  const assignedCount = tasks?.filter((t) => t.status === 'ASSIGNED').length ?? 0
  const doneCount = tasks?.filter((t) => t.status === 'COMPLETED' || t.status === 'CLOSED').length ?? 0
  const endedCount = tasks?.filter((t) => t.status === 'CANCELLED' || t.status === 'REJECTED').length ?? 0

  const TABS = [
    { value: 'matching', label: 'Đang ghép việc', count: matchingCount },
    { value: 'needsAction', label: 'Cần bạn xử lý', count: needsActionCount },
    { value: 'assigned', label: 'Đã giao', count: assignedCount },
    { value: 'done', label: 'Đã xong', count: doneCount },
    { value: 'ended', label: 'Huỷ & từ chối', count: endedCount },
  ]

  // Chip loc ly do trong tab "Huy & tu choi" - chi 2 gia tri TaskStatus thuc su tuong ung
  // "da ket thuc khong thanh" (xem isTaskDimmed); khong co "Het han" vi khong co trang thai
  // nao trong TaskStatus nghia la vay cho Poster (khac mau tham khao).
  const ENDED_REASON_CHIPS: { value: EndedReason; label: string }[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'cancel', label: 'Đã huỷ' },
    { value: 'admin', label: 'Admin từ chối' },
  ]

  const shown = useMemo(() => {
    if (!tasks) return []
    let list = tasks
    if (tab === 'matching') list = list.filter((t) => t.status === 'OPEN')
    else if (tab === 'needsAction') list = list.filter(needsAction)
    else if (tab === 'assigned') list = list.filter((t) => t.status === 'ASSIGNED')
    else if (tab === 'done') list = list.filter((t) => t.status === 'COMPLETED' || t.status === 'CLOSED')
    else if (tab === 'ended') {
      list = list.filter((t) => t.status === 'CANCELLED' || t.status === 'REJECTED')
      if (endedReason === 'cancel') list = list.filter((t) => t.status === 'CANCELLED')
      else if (endedReason === 'admin') list = list.filter((t) => t.status === 'REJECTED')
    }
    if (q.trim()) list = list.filter((t) => t.title.toLowerCase().includes(q.trim().toLowerCase()))
    // Day viec da ket thuc (bi admin tu choi/da huy, da lam mau toi o TaskRow) xuong cuoi danh
    // sach - giu nguyen thu tu tuong doi trong tung nhom (Array.prototype.sort on dinh tu
    // ES2019), dong bo voi TaskerJobsPage.tsx. Vo hai trong tab "ended" (ca danh sach deu
    // dimmed) nhung giu de khong phai re nhanh rieng.
    return [...list].sort((a, b) => Number(isTaskDimmed(a)) - Number(isTaskDimmed(b)))
  }, [tasks, tab, endedReason, q])

  const upcoming = useMemo(() => {
    if (!tasks) return []
    const now = Date.now()
    return tasks
      .filter((t) => t.scheduledAt && new Date(t.scheduledAt).getTime() > now)
      .sort((a, b) => new Date(a.scheduledAt!).getTime() - new Date(b.scheduledAt!).getTime())
      .slice(0, 5)
  }, [tasks])

  return (
    <AppShell
      navValue="jobs"
      title="Việc của tôi"
      subtitle={`${matchingCount} việc đang ghép việc · ${tasks?.length ?? 0} việc đã đăng`}
      actions={<Button icon="file-plus-2" onClick={() => navigate('/dang-viec')}>Đăng việc mới</Button>}
    >
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div style={{ display: 'grid', gridTemplateColumns: '2.3fr 1fr', gap: 'var(--sp-6)', alignItems: 'start' }}>
        <div className="flex flex-col gap-5">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 'var(--sp-4)' }}>
            <Card interactive padding="var(--sp-5)" onClick={() => setTab('matching')} style={{ textAlign: 'left' }}>
              <div className="tc-label">Việc đang ghép việc</div>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h1)', fontWeight: 'var(--fw-bold)', lineHeight: 1.1, marginTop: 4 }}>{matchingCount}</div>
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>đang tìm Tasker</div>
            </Card>
            <Card interactive padding="var(--sp-5)" onClick={() => setTab('assigned')} style={{ textAlign: 'left' }}>
              <div className="tc-label">Việc đã giao</div>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h1)', fontWeight: 'var(--fw-bold)', lineHeight: 1.1, marginTop: 4 }}>{assignedCount}</div>
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>đã nhận Tasker</div>
            </Card>
            <Card interactive tone="money" padding="var(--sp-5)" onClick={() => setTab('needsAction')} style={{ textAlign: 'left' }}>
              <div className="tc-label">Cần bạn xử lý</div>
              <div className="tc-num" style={{ fontSize: 'var(--fs-h1)', fontWeight: 'var(--fw-bold)', lineHeight: 1.1, marginTop: 4 }}>{needsActionCount}</div>
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>duyệt ứng viên · chốt giá</div>
            </Card>
          </div>

          <Tabs tabs={TABS} value={tab} onChange={(v) => setTab(v as TaskTab)} />

          <Input
            icon="search"
            placeholder="Tìm theo tên công việc…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />

          {tab === 'ended' && (
            <div className="flex flex-wrap gap-2">
              {ENDED_REASON_CHIPS.map((c) => (
                <Chip key={c.value} selected={endedReason === c.value} onClick={() => setEndedReason(c.value)}>
                  {c.label}
                </Chip>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-4">
            {shown.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onEdit={() => setEditTask(task)}
                onCancel={() => setCancelTarget(task)}
              />
            ))}
            {tasks && shown.length === 0 && (
              tasks.length === 0
                ? (
                    <EmptyState
                      icon="clipboard-list"
                      title="Bạn chưa đăng công việc nào"
                      action={<Button icon="file-plus-2" onClick={() => navigate('/dang-viec')}>Đăng việc đầu tiên</Button>}
                    />
                  )
                : <EmptyState icon="check-check" title="Không có việc nào ở đây" />
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5" style={{ position: 'sticky', top: 'var(--sp-5)' }}>
          <Card padding="var(--sp-5)">
            <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>Lịch việc sắp tới</div>
            {upcoming.length === 0 && (
              <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có việc nào đặt thời gian sắp tới.</p>
            )}
            {upcoming.map((task) => (
              <div key={task.id} style={{ display: 'flex', gap: 'var(--sp-3)', padding: 'var(--sp-3) 0', borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}>
                <div className="tc-num" style={{ flex: '0 0 auto', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--teal-700)' }}>
                  {formatWeekdayTime(task.scheduledAt!)}
                </div>
                <div style={{ flex: 1, fontSize: 'var(--fs-sm)', lineHeight: 1.4 }}>{task.title}</div>
              </div>
            ))}
          </Card>

          <Card tone="money" padding="var(--sp-5)">
            <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Tiền của bạn trong tuần</div>
            <DataRow label="Đang tạm giữ" value="—" numeric strong />
            <DataRow label="Chờ thanh toán" value="—" numeric />
            <DataRow label="Phí nền tảng dự kiến" value="—" numeric />
            <p style={{ margin: 0, marginTop: 'var(--sp-2)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Xem trước giao diện — số liệu tạm giữ/giải ngân thật sẽ có khi module Thanh toán hoàn thiện tổng hợp theo tuần.
            </p>
          </Card>

          <Alert tone="info" title="Tiền được giữ riêng theo từng việc">
            Nghiệm thu một việc không ảnh hưởng số dư của các việc còn lại.
          </Alert>

          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Mỗi việc có một trang riêng: tin nhắn với người nhận việc, chi phí phát sinh, tiền tạm giữ và lịch sử giá đều nằm trong trang đó. Bấm vào một việc để mở.
          </p>
        </div>
      </div>

      {editTask && (
        <EditTaskDialog task={editTask} onClose={() => setEditTask(null)} onSaved={refresh} />
      )}
      {cancelTarget && (
        <CancelTaskDialog task={cancelTarget} onClose={() => setCancelTarget(null)} onCancelled={refresh} />
      )}
    </AppShell>
  )
}

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { NotificationType } from '../api/notifications.ts'
import { useNotificationRefresh } from '../features/notifications/useNotificationRefresh.ts'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { JobLifecycleTracker } from '../features/tasks/components/JobLifecycleTracker.tsx'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../components/AppShell.tsx'
import { DialogViewport } from '../components/DialogViewport.tsx'
import { DirectionsModal } from '../components/DirectionsModal.tsx'
import { ImageLightbox } from '../components/ImageLightbox.tsx'
import { NoticeList } from '../components/NoticeList.tsx'
import { applyFromInquiry, getMyApplications, getMyPlatformFeeObligations, withdrawApplication } from '../api/tasks.ts'
import type { MyApplicationResponse, MyPlatformFeeObligation, TaskApplicationStatus } from '../api/tasks.ts'
import { acceptInvite, declineInvite, getMyInvites } from '../api/matching.ts'
import { BANK_MISSING_HINT, useBankLinked } from '../features/tasker/useBankLinked.ts'
import { BankLinkNotice } from '../features/tasker/BankLinkNotice.tsx'
import { useScheduleConflictGuard } from '../features/tasker/useScheduleConflictGuard.tsx'
import type { MyInviteResponse, TaskerInviteStatus } from '../api/matching.ts'
import { taskerAcceptedNeedsAction, taskerFeeObligationOf, taskerNeedsActionApplications } from '../features/tasks/needsAction.ts'
import { formatVnd } from '../features/chat/chatFormat.ts'
import { ApiError } from '../api/client.ts'
import { getSystemParameters } from '../api/systemParameters.ts'
import { getOverviewSummary } from '../api/payment.ts'
import { LOCATION_TYPE_LABELS } from '../utils/locationType.ts'
import { SUPPLIES_STATUS_LABELS } from '../utils/suppliesStatus.ts'
import { useImageLightbox } from '../utils/useImageLightbox.ts'
import { useLockBodyScroll } from '../utils/useLockBodyScroll.ts'
import { useToastStore } from '../stores/useToastStore.ts'
import { lifecycleStepFor } from './MyTasksPage.tsx'
import { UrgentBadge } from '../features/tasks/UrgentBadge.tsx'
import { CallButton } from '../features/call/CallButton.tsx'
import { isCallWindowOpen } from '../features/call/callWindow.ts'
import { useTaskTimingParams } from '../features/tasks/taskTiming.ts'

// Nhan/tone rieng cho TaskApplicationStatus - KHONG dung vocabulary cua StatusPill (component
// do chi danh cho trang thai booking/thanh toan, xem 01-domain-glossary.md), cung nguyen tac
// da ap dung cho TASK_STATUS_LABEL o MyTasksPage.tsx (Poster). Mo rong tu 4 len 10 gia tri o
// Round B0-B6 module Chat - xem TaskApplicationStatus trong api/tasks.ts.
export const APPLICATION_STATUS_LABEL: Record<TaskApplicationStatus, string> = {
  PENDING: 'Chờ xác nhận',
  ACCEPTED: 'Đã nhận việc',
  NEEDS_RECONFIRM: 'Cần ứng tuyển lại',
  REJECTED: 'Bị từ chối',
  INQUIRING: 'Đang hỏi thêm',
  INVITED: 'Bạn được mời',
  WITHDRAWN: 'Đã rút ứng tuyển',
  REJECTED_AUTO: 'Việc đã giao người khác',
  DECLINED: 'Đã từ chối lời mời',
  INVITE_EXPIRED: 'Lời mời đã hết hạn',
  // Them cho UC07 (Poster huy/sua viec da dang).
  CANCELLED: 'Công việc đã huỷ',
  TIME_CHANGED_NEEDS_RECONFIRM: 'Cần bạn xác nhận lại',
}
export const APPLICATION_STATUS_TONE: Record<TaskApplicationStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  PENDING: 'info',
  ACCEPTED: 'success',
  NEEDS_RECONFIRM: 'warning',
  REJECTED: 'neutral',
  INQUIRING: 'info',
  INVITED: 'warning',
  WITHDRAWN: 'neutral',
  REJECTED_AUTO: 'neutral',
  DECLINED: 'danger',
  INVITE_EXPIRED: 'neutral',
  CANCELLED: 'neutral',
  TIME_CHANGED_NEEDS_RECONFIRM: 'warning',
}

// Icon Lucide theo ten hien thi cua 5 nhom dich vu dien-nuoc co dinh (xem CLAUDE.md "Pham vi la
// 5 nhom dich vu dien-nuoc") - chi de trang tri truoc nhan danh muc o the "Viec cua toi"
// (2026-10-06, yeu cau nguoi dung), cung bo icon da dung o CATEGORY_ICON (TaskerSkillsPage.tsx)
// nhung doi key sang categoryName vi MyApplicationResponse khong co category code.
export const CATEGORY_ICON_BY_NAME: Record<string, string> = {
  'Điện dân dụng': 'lightbulb',
  'Điện lạnh': 'snowflake',
  'Điện công nghiệp quy mô nhỏ': 'factory',
  'Cấp thoát nước': 'droplets',
  'Lắp đặt và bảo trì thiết bị nước': 'shower-head',
}

/**
 * Nhan/tone badge trang thai 1 don, uu tien hasBooking truoc status - don UNG VIEN THANG cua
 * UC11 "Chon nguoi nay" GIU NGUYEN status=PENDING (xem Javadoc TaskApplicationService.confirm()
 * ben BE) nen APPLICATION_STATUS_LABEL[PENDING]="Chờ xác nhận" se sai hoan toan mot khi da co
 * booking - phai ghi de rieng thanh "Đã nhận việc" (yeu cau nguoi dung 2026-09-28). Mo rong
 * 2026-10-06 (yeu cau nguoi dung): hasBooking + taskStatus COMPLETED/CLOSED doi sang nhan rieng
 * (dong bo TASK_STATUS_LABEL ben MyTasksPage.tsx) de phan biet "Da xong" voi "Da nhan" dang lam;
 * PENDING/INQUIRING/INVITED (chua duoc chon, viec con OPEN) gop chung thanh badge "Đang ghép việc"
 * (doi tu 3 nhan rieng le truoc day) mirror cach Poster doi badge OPEN - 1 cong viec dang ghep
 * du la Tasker tu ung tuyen, dang hoi them, hay duoc Poster moi truc tiep deu la cung 1 trang
 * thai doi voi Tasker ("dang cho duoc chon"), khac biet chi con nam o dong meta ben duoi
 * (xem ApplicationRow). NEEDS_RECONFIRM/TIME_CHANGED_NEEDS_RECONFIRM GIU NGUYEN nhan rieng vi
 * ban than no da la tin hieu "can hanh dong", lam mo di se mat canh bao.
 */
export function applicationStatusBadge(application: MyApplicationResponse): { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' } | null {
  if (application.hasBooking) {
    if (application.taskStatus === 'COMPLETED') return { label: 'Hoàn tất', tone: 'success' }
    if (application.taskStatus === 'CLOSED') return { label: 'Đã đóng', tone: 'neutral' }
    return { label: 'Đã nhận việc', tone: 'success' }
  }
  if ((application.status === 'PENDING' || application.status === 'INQUIRING' || application.status === 'INVITED')
    && application.taskStatus === 'OPEN') {
    return { label: 'Đang ghép việc', tone: 'success' }
  }
  // Viec da bi admin tu choi (taskStatus REJECTED) hoac Poster huy (CANCELLED) nhung don van con
  // nguyen status "dang cho" (PENDING/INQUIRING/INVITED/NEEDS_RECONFIRM/TIME_CHANGED_NEEDS_
  // RECONFIRM, chua duoc BE cap nhat rieng) - an badge nay di de khong hien "Chờ xác nhận" gay
  // hieu lam vi viec thuc ra da ket thuc (yeu cau nguoi dung 2026-10-13). REJECTED da co badge
  // rieng "Việc bị admin từ chối" canh ben, CANCELLED dua vao mau the da dimmed (isApplicationDimmed).
  if ((application.taskStatus === 'REJECTED' || application.taskStatus === 'CANCELLED' || application.taskStatus === 'EXPIRED')
    && (['PENDING', 'INQUIRING', 'INVITED', 'NEEDS_RECONFIRM', 'TIME_CHANGED_NEEDS_RECONFIRM'] as TaskApplicationStatus[])
      .includes(application.status)) {
    return null
  }
  // Viec tu het han (2026-11-13): don bi BE chuyen CANCELLED nhung nhan "Công việc đã huỷ" se sai (khong phai Poster huy).
  if (application.taskStatus === 'EXPIRED') return { label: 'Việc đã hết hạn', tone: 'neutral' }
  return { label: APPLICATION_STATUS_LABEL[application.status], tone: APPLICATION_STATUS_TONE[application.status] }
}

/**
 * Vi tri tren JobLifecycleTracker 6 buoc (xem features/tasks/components/JobLifecycleTracker.tsx -
 * thay "Tam giu" bang "Cho xac nhan", yeu cau nguoi dung 2026-11-01) cho 1 don ung tuyen - tai su
 * dung lifecycleStepFor(taskStatus, bookingStatus === AWAITING_CONFIRMATION) cua MyTasksPage.tsx
 * (Poster) khi da co booking de 2 ben hien dung 1 buoc cho cung 1 viec tai cung 1 thoi diem. Chua co booking (PENDING/INQUIRING/INVITED/NEEDS_RECONFIRM/
 * TIME_CHANGED_NEEDS_RECONFIRM, viec con OPEN) khop step 1 "Ghep viec" - giong Poster luc
 * task.status=OPEN. null nghia la don da ket thuc (rut/tu choi/het han) hoac viec OPEN da bi
 * admin tu choi - khong hien tracker cho cac truong hop nay.
 */
// Dong meta phan biet rieng cho 3 trang thai vua gop chung badge "Đang ghép việc" (xem
// applicationStatusBadge) - theo mau tham khao nguoi dung gui (badge chung, chu thich rieng nam
// ngay sau gio hen trong dong meta). Export de TaskerJobDetailPage.tsx dung lai dong meta GIONG
// HET the "Viec cua toi" (yeu cau nguoi dung 2026-10-06), thay vi lap logic rieng.
export function applicationMatchingHint(application: MyApplicationResponse): string | null {
  if (application.hasBooking || application.taskStatus !== 'OPEN') return null
  if (application.status === 'INVITED') return 'Bạn được mời'
  if (application.status === 'INQUIRING') return 'Đang hỏi thêm'
  if (application.status === 'PENDING') return 'Đã ứng tuyển'
  return null
}

export function applicationLifecycleStep(application: MyApplicationResponse): number | null {
  if (application.hasBooking) return lifecycleStepFor(application.taskStatus, application.bookingStatus === 'AWAITING_CONFIRMATION')
  if (application.taskStatus === 'OPEN' && (
    application.status === 'PENDING' || application.status === 'INQUIRING' || application.status === 'INVITED'
    || application.status === 'NEEDS_RECONFIRM' || application.status === 'TIME_CHANGED_NEEDS_RECONFIRM'
  )) return 1
  return null
}

/** Don da ket thuc khong con hoat dong (tu choi/rut/bi admin tu choi/bi Poster huy) - dung chung
 * cho ca mau toi cua ApplicationRow lan thu tu sap xep (day xuong cuoi) o tab "Tat ca" cua
 * TaskerJobsPage. Them CANCELLED (2026-10-13, yeu cau nguoi dung) de the viec bi Poster huy xam
 * mau giong cac the da ket thuc khac thay vi giu nen trang nhu dang hoat dong.
 * Export de TaskerJobDetailPage.tsx (trang chi tiet mo rong) dung lai. */
export function isApplicationDimmed(application: MyApplicationResponse) {
  return application.status === 'WITHDRAWN' || application.status === 'REJECTED' || application.status === 'REJECTED_AUTO'
    || application.status === 'CANCELLED'
    || application.taskStatus === 'REJECTED' || application.taskStatus === 'CANCELLED' || application.taskStatus === 'EXPIRED'
}

/** "Thứ 5, 14:00" - dung cho lich viec sap toi va nhan gio trong danh sach. */
function formatWeekdayTime(iso: string) {
  const date = new Date(iso)
  const weekday = date.toLocaleDateString('vi-VN', { weekday: 'long' })
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${time}`
}

// Cung quy uoc voi SuggestedTaskersPanel.tsx/SuggestedTaskerDetailDialog.tsx (module Matching):
// 1 chu so thap phan, hien thi khoang cach giua ho so Tasker va dia diem cong viec. Export de
// TaskerJobDetailPage.tsx dung lai cho badge khoang cach o dau trang chi tiet.
export function formatDistance(km: number) {
  return `${km.toFixed(1)} km`
}

// formatBudget/formatDateTime: cung mau MyTasksPage.tsx (Poster) - dung cho ApplicationDetailDialog
// va TaskerJobDetailPage.tsx. Export de dung lai, tranh dinh nghia lan thu 3.
export function formatBudget(amount: number | null) {
  return amount != null ? `${amount.toLocaleString('vi-VN')} đ` : 'Thoả thuận'
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN')
}

interface ScheduleClash {
  first: MyApplicationResponse
  second: MyApplicationResponse
  gapMinutes: number
}

/**
 * Canh bao 2 viec DA NHAN (status ACCEPTED) co scheduledAt cach nhau duoi {@code windowMinutes} phut
 * (ke ca trung gio, gap am) - dung du lieu that (taskScheduledAt) thay vi startHour/durationHours
 * minh hoa nhu truoc, vi backend chua co thoi luong du kien cho tung viec. windowMinutes la tham so
 * he thong booking_conflict_window_minutes (cung con so BE dung de chan luc Poster chon Tasker, doi
 * tu 60 co dinh sang tham so 2026-11-05); chua tai duoc (null) thi khong canh bao. Day la lop bao an
 * toan cho cac duong BE khong chan (doi lich, du lieu cu), khong phai duong chinh.
 */
function findScheduleClashes(jobs: MyApplicationResponse[], windowMinutes: number | null): ScheduleClash[] {
  if (windowMinutes == null) return []
  const withSchedule = jobs.filter((j) => j.taskScheduledAt != null)
  const sorted = [...withSchedule].sort(
    (a, b) => new Date(a.taskScheduledAt!).getTime() - new Date(b.taskScheduledAt!).getTime(),
  )
  const clashes: ScheduleClash[] = []
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]
    const current = sorted[i]
    const gapMinutes = Math.round(
      (new Date(current.taskScheduledAt!).getTime() - new Date(prev.taskScheduledAt!).getTime()) / 60000,
    )
    if (gapMinutes < windowMinutes) clashes.push({ first: prev, second: current, gapMinutes })
  }
  return clashes
}

interface ApplicationDetailDialogProps {
  application: MyApplicationResponse
  onClose: () => void
}

/** Xem chi tiet 1 viec da ung tuyen/da nhan - tuong tu TaskDetailDialog cua MyTasksPage.tsx
 * (Poster) de dong bo giao dien giua 2 vai tro, nhung khong co LifecycleTracker/ApplicantsPanel
 * (Tasker khong xac nhan ung vien). Dung lai du lieu da co san tu getMyApplications(), khong
 * goi rieng request nao khac. Loai dia diem/luu y/tinh trang vat tu (2026-09-14) hien bang
 * DataRow, an han khi null/rong (tru "Tinh trang vat tu" - luon bat buoc co gia tri). */
export function ApplicationDetailDialog({ application, onClose }: ApplicationDetailDialogProps) {
  useLockBodyScroll(true)
  const lightbox = useImageLightbox()
  const badge = applicationStatusBadge(application)

  return (
    <DialogViewport>
      <Dialog title={application.taskTitle} subtitle={application.categoryName} onClose={onClose} className="tc-dialog-title-fill" style={{ maxWidth: 640 }}>
        <div style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}>
          <div className="flex flex-col gap-4">
            {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
            {application.taskStatus === 'REJECTED' && <Badge tone="danger">Việc bị admin từ chối</Badge>}

            {application.taskImageUrls.length > 0 && (
              <Button
                variant="secondary" size="sm" icon="image"
                onClick={() => lightbox.open(application.taskImageUrls, 0)}
                style={{ alignSelf: 'flex-start' }}
              >
                Xem ảnh ({application.taskImageUrls.length})
              </Button>
            )}

            <p style={{ fontSize: 'var(--fs-body)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{application.taskDescription}</p>

            <DataRow label="Địa chỉ" value={application.taskAddressText} />
            {application.taskLocationType && <DataRow label="Loại địa điểm" value={LOCATION_TYPE_LABELS[application.taskLocationType]} />}
            {application.taskArrivalNotes && <DataRow label="Lưu ý khi tới nơi" value={application.taskArrivalNotes} />}
            <DataRow label="Tình trạng vật tư" value={SUPPLIES_STATUS_LABELS[application.taskSuppliesStatus]} />
            {application.taskSuppliesNote && <DataRow label="Mô tả thêm về vật tư" value={application.taskSuppliesNote} />}
            <DataRow label={application.taskBudgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'} value={formatBudget(application.taskBudgetAmount)} numeric />
            {/* Gio hen = gio Tasker CO MAT tai noi lam viec (quyet dinh nguoi dung 2026-11-04). */}
            <DataRow label="Có mặt lúc" value={application.taskScheduledAt ? formatDateTime(application.taskScheduledAt) : 'Chưa xác định'} />
            <DataRow label="Ứng tuyển lúc" value={formatDateTime(application.createdAt)} />

            {application.message && (
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                Lời nhắn của bạn: <span style={{ color: 'var(--text-body)' }}>{application.message}</span>
              </div>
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

interface ApplicationRowProps {
  application: MyApplicationResponse
  platformFeeRate: number | null
  onWithdraw: () => void
  withdrawing: boolean
  onApplyFromInquiry: () => void
  applying: boolean
  /** Chua co tai khoan ngan hang VERIFIED - khoa nut Ung tuyen (BE chan, xem useBankLinked). */
  bankMissing: boolean
  /** Nghia vu phi nen tang chua nop cua viec nay (luong tra tien mat) - hien dong nhac + nut Thanh toan. */
  feeObligation: MyPlatformFeeObligation | null
}

/** Mot dong viec da ung tuyen/da nhan - phong theo bo cuc TaskRow cua MyTasksPage.tsx (Poster) de
 * dong bo giao dien giua 2 vai tro. Ca card la 1 nut bam (Card interactive + onClick) dieu huong
 * sang /tim-viec/:taskId (TaskerJobDetailPage.tsx, da mo rong de hien ca nhanh "da ung tuyen"),
 * thay cho nut "Xem chi tiet" rieng truoc day (yeu cau nguoi dung 2026-10-05, theo mau tham khao) -
 * chevron-right ben phai la dau hieu "bam de xem chi tiet". Vung nut hanh dong chan noi bubble
 * bang stopPropagation de khong vo tinh dieu huong khi bam nut (Nhan tin/Vao viec/Chi duong/...). */
function ApplicationRow({
  application, platformFeeRate, onWithdraw, withdrawing, onApplyFromInquiry, applying, bankMissing, feeObligation,
}: ApplicationRowProps) {
  // Uu tien gia THAT da chot qua chat (agreedPriceAmount, doc tu task_price_history ben BE) -
  // chi fallback ve ngan sach goc khi chua co de xuat nao duoc chap nhan. Ca hai null (viec
  // "thoa thuan" ma chua chot gia lan nao) thi khong co gi de tru phi, giu nguyen nhan "Ngan
  // sach"/"Thoa thuan" nhu cu (yeu cau nguoi dung 2026-09-28).
  const payoutBaseAmount = application.agreedPriceAmount ?? application.taskBudgetAmount
  const navigate = useNavigate()
  const [showDirections, setShowDirections] = useState(false)
  const isDimmed = isApplicationDimmed(application)
  const badge = applicationStatusBadge(application)
  const step = applicationLifecycleStep(application)
  const matchingHint = applicationMatchingHint(application)
  // Nut Goi ngoai the (2026-11-16): chi hien khi booking trong cua so cho phep goi (khop BE ChatCallService).
  const { startMovingLeadMinutes } = useTaskTimingParams()
  // Don trung qua "Chon nguoi nay" khong chuyen ACCEPTED (gia tri legacy, xem isAccepted()) - chi dua vao bookingStatus.
  const showCall = isCallWindowOpen(application.bookingStatus, application.taskScheduledAt, startMovingLeadMinutes)

  // Gop banner "doi thoi gian" + "de xuat gia" thanh 1 the duy nhat - moi loai thong bao 1 dong
  // rieng ben trong CUNG 1 Alert (2026-10-13, yeu cau nguoi dung tach rieng dong doi thoi gian
  // thay vi noi chung 1 cau bang dau phay nhu ban truoc) - khong con nut hanh dong nao ben trong
  // (Dong y/Tu choi/Xem trong tin nhan, truoc day o day) - cac nut that (Nhan tin/Van nhan viec/
  // Rut ung tuyen) van nam o hang nut duoi the, khong doi. Sap xep theo occurredAt tang dan -
  // dong nao xay ra TRUOC hien truoc, dung timeChangedAt/pendingProposalAt that tu BE thay vi
  // thu tu co dinh.
  const notices: { key: string; occurredAt: string; tone: 'warning' | 'money'; icon: string; text: ReactNode }[] = []
  if (application.status === 'TIME_CHANGED_NEEDS_RECONFIRM' && application.taskStatus === 'OPEN'
    && application.timeChangePending && application.timeChangedAt) {
    notices.push({
      key: 'time-change',
      occurredAt: application.timeChangedAt,
      tone: 'warning',
      icon: 'triangle-alert',
      text: <>Người đăng đổi giờ làm sang <strong>{application.taskScheduledAt ? formatWeekdayTime(application.taskScheduledAt) : 'giờ chưa xác định'}</strong>.</>,
    })
  }
  // Poster tu choi de xuat gia (2026-11-06): moc that la luc don chuyen sang cho xac nhan (respondedAt).
  if (application.status === 'TIME_CHANGED_NEEDS_RECONFIRM' && application.taskStatus === 'OPEN'
    && application.priceRejectionPending && application.respondedAt) {
    notices.push({
      key: 'price-rejected',
      occurredAt: application.respondedAt,
      tone: 'money',
      icon: 'hand-coins',
      text: <>Người đăng đã từ chối đề xuất giá của bạn. Nếu vẫn nhận việc, giá chốt là <strong className="tc-num">{formatBudget(application.taskBudgetAmount)}</strong>.</>,
    })
  }
  if (application.pendingProposalAmount != null && application.pendingProposalProposedBy === 'POSTER' && application.pendingProposalAt) {
    notices.push({
      key: 'price-proposal',
      occurredAt: application.pendingProposalAt,
      tone: 'money',
      icon: 'hand-coins',
      text: <>Người đăng vừa đề xuất giá mới <strong className="tc-num">{formatBudget(application.pendingProposalAmount)}</strong>.</>,
    })
  }
  notices.sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime())
  // Viec DA nhan ma Poster vua de xuat doi gio lam viec, Tasker chua tra loi (2026-10-27, yeu cau
  // nguoi dung: thong bao cu the, tin nhan chat thuong khong tinh) - cung dieu kien dua viec vao
  // tab "Cần bạn xử lý" (xem taskerAcceptedNeedsAction). Chua co moc thoi gian that cua de xuat nen
  // xep SAU cac thong bao co occurredAt thay vi chen vao danh sach da sap.
  const rescheduleNotice = taskerAcceptedNeedsAction(application) && application.pendingRescheduleProposedTime
    ? <>{application.posterName ?? 'Người đăng việc'} đề xuất đổi giờ làm sang <strong>{formatWeekdayTime(application.pendingRescheduleProposedTime)}</strong>, đang chờ bạn đồng ý.</>
    : null
  // Viec tra tien mat con no phi nen tang (2026-11-08, yeu cau nguoi dung: thay banner chung o dau trang) -
  // dong nhac rieng tren dung the viec, kem nut "Thanh toán" o hang nut duoi.
  const feeNotice = feeObligation
    ? (feeObligation.status === 'OVERDUE'
      ? <>Đã quá hạn nộp phí nền tảng <strong className="tc-num">{formatVnd(feeObligation.amount)}</strong> ({new Date(feeObligation.dueAt).toLocaleString('vi-VN')}) - bạn sẽ không nhận được việc mới cho đến khi nộp xong.</>
      : <>Cần nộp phí nền tảng <strong className="tc-num">{formatVnd(feeObligation.amount)}</strong> trước {new Date(feeObligation.dueAt).toLocaleString('vi-VN')}. Hệ thống không giữ khoản tiền công nên bạn tự nộp phần phí nền tảng cho TaskConnect.</>)
    : null

  return (
    <Card
      tone={isDimmed ? 'sunken' : 'plain'}
      interactive
      onClick={() => navigate(`/tim-viec/${application.taskId}`, {
        state: { applicationId: application.applicationId },
      })}
      padding="var(--sp-4) var(--sp-5)"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}
    >
      <div className="flex gap-4 items-start">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="flex items-center gap-2 flex-wrap">
            {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
            {application.taskStatus === 'REJECTED' && <Badge tone="danger">Việc bị admin từ chối</Badge>}
            {matchingHint && <Badge tone="neutral">{matchingHint}</Badge>}
            {application.taskUrgent && application.taskStatus === 'OPEN' && <UrgentBadge />}
          </div>
          <strong style={{ display: 'block', marginTop: 6, fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.35 }}>
            {application.taskTitle}
          </strong>
          <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1"><Icon name={CATEGORY_ICON_BY_NAME[application.categoryName] ?? 'wrench'} size={15} />{application.categoryName}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Icon name="clock" size={15} />
              {application.taskScheduledAt ? formatWeekdayTime(application.taskScheduledAt) : 'Thời gian thoả thuận'}
            </span>
            <span>·</span>
            <span className="flex items-center gap-1"><Icon name="user" size={15} />{application.posterName ?? 'Người đăng việc'}</span>
            {application.distanceKm != null && (
              <>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <Icon name="map-pin" size={15} />
                  Cách {formatDistance(application.distanceKm)}
                </span>
              </>
            )}
          </div>
        </div>
        <div style={{ flex: '0 0 auto' }}>
          {payoutBaseAmount != null
            ? (platformFeeRate != null
                ? (
                    <MoneyAmount
                      value={payoutBaseAmount * (1 - platformFeeRate)}
                      size="md" tone="money" label="Bạn nhận được"
                      style={{ alignItems: 'flex-end' }}
                    />
                  )
                : <MoneyAmount value={payoutBaseAmount} size="md" label="Ngân sách" style={{ alignItems: 'flex-end' }} />)
            : (
                <div className="flex flex-col" style={{ alignItems: 'flex-end' }}>
                  <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>Bạn nhận được</span>
                  <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Chưa chốt giá</span>
                </div>
              )}
        </div>
        <Icon name="chevron-right" size={20} style={{ alignSelf: 'center', flexShrink: 0, color: 'var(--text-faint)' }} />
      </div>

      {step != null && (
        <div style={{ overflowX: 'auto' }}>
          <JobLifecycleTracker current={step} style={{ minWidth: 420 }} />
        </div>
      )}

      {application.message && (
        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
          Lời nhắn của bạn: <span style={{ color: 'var(--text-body)' }}>{application.message}</span>
        </div>
      )}

      {/* The duy nhat cho ca 2 loai thong bao (doi thoi gian / de xuat gia) - moi loai 1 dong
          rieng ben trong CUNG 1 Alert (2026-10-13, yeu cau nguoi dung) - khong con nut hanh dong
          nao ben trong (Dong y/Tu choi/Xem trong tin nhan deu CHI lam duoc trong khung chat;
          "Van nhan viec"/"Rut ung tuyen" chi con lam duoc o trang chi tiet viec/khung chat, KHONG
          con o man nay - yeu cau nguoi dung 2026-10-13, xem Javadoc TaskApplicationResponse.
          pendingProposalAmount ben BE). icon/tone cua ca the lay theo thong bao XAY RA SOM NHAT
          (notices[0]), tung dong xep theo dung thu tu thoi gian xay ra. */}
      <NoticeList
        rows={[
          ...notices.map((notice) => ({ key: notice.key, icon: notice.icon, text: notice.text })),
          ...(rescheduleNotice ? [{ key: 'reschedule', icon: 'calendar-clock', text: rescheduleNotice }] : []),
          ...(feeNotice ? [{ key: 'platform-fee', icon: 'receipt', text: feeNotice }] : []),
        ]}
      />

      <div
        className="flex items-center gap-3"
        style={{ paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <Button
          variant="secondary" size="sm" icon="message-square"
          onClick={() => navigate(`/tin-nhan/${application.applicationId}`, {
            state: { counterpartName: application.posterName },
          })}
        >
          Nhắn người đăng
        </Button>
        {showCall && (
          <CallButton
            size="sm" enabled applicationId={application.applicationId}
            peerName={application.posterName ?? 'Người đăng'} label="Gọi người đăng"
          />
        )}
        {feeObligation && (
          <Button variant="money" size="sm" icon="credit-card" onClick={() => navigate(`/tim-viec/${application.taskId}`, { state: { applicationId: application.applicationId } })}>
            Thanh toán {formatVnd(feeObligation.amount)}
          </Button>
        )}
        {application.status === 'ACCEPTED' && (
          <>
            <Button size="sm" icon="hard-hat" onClick={() => navigate(`/tim-viec/${application.taskId}`)}>Vào việc</Button>
            <Button variant="ghost" size="sm" icon="navigation" onClick={() => setShowDirections(true)}>
              Chỉ đường
            </Button>
          </>
        )}
        {application.status === 'NEEDS_RECONFIRM' && (
          <Button size="sm" icon="refresh-cw" onClick={() => navigate(`/tim-viec/${application.taskId}`)}>Ứng tuyển lại</Button>
        )}
        {application.status === 'INQUIRING' && application.taskStatus === 'OPEN' && (
          <Button size="sm" icon="send" disabled={applying || bankMissing} title={bankMissing ? BANK_MISSING_HINT : undefined} onClick={onApplyFromInquiry}>
            {applying ? 'Đang gửi…' : 'Ứng tuyển'}
          </Button>
        )}
        {/* UC07 Tier 3: nut "Van nhan viec" (xac nhan lai gio moi, tro ve PENDING) BO khoi man
            nay (yeu cau nguoi dung 2026-10-13, chap nhan mat chuc nang o day) - Tasker van lam
            duoc hanh dong nay o trang chi tiet viec (TaskerJobDetailPage.tsx, nut "Tiep tuc voi
            gio moi") hoac trong khung chat (InboxPage.tsx, TimeChangeReconfirmCard.tsx). */}
        {/* danger: rut ung tuyen la hanh dong huy, dung mau do de canh bao ro rang (dong bo voi InboxPage).
            taskStatus === 'OPEN': an nut nay ngay khi Poster da "Chon nguoi nay" - luc do status
            van la PENDING nhung task da ASSIGNED nen khong con rut duoc nua. Mo rong sang
            TIME_CHANGED_NEEDS_RECONFIRM (UC07 Tier 3) - Tasker khong dong y gio moi thi rut. */}
        {(application.status === 'PENDING' || application.status === 'TIME_CHANGED_NEEDS_RECONFIRM')
          && application.taskStatus === 'OPEN' && (
          <Button variant="danger" size="sm" icon="undo-2" disabled={withdrawing} onClick={onWithdraw}>
            {withdrawing ? 'Đang rút…' : 'Rút ứng tuyển'}
          </Button>
        )}
        <div style={{ marginLeft: 'auto' }} />
        {application.status !== 'REJECTED' && (
          <Button variant="ghost" size="sm" icon="receipt-text" onClick={() => navigate('/thu-nhap')}>Xem thu nhập</Button>
        )}
      </div>

      {showDirections && (
        <DirectionsModal
          destination={{ lat: application.taskLat, lng: application.taskLng, addressText: application.taskAddressText }}
          onClose={() => setShowDirections(false)}
        />
      )}
    </Card>
  )
}

// Nhan/tone rieng cho TaskerInviteStatus - loi moi Poster chu dong gui (UC09 mo rong, xem
// api/matching.ts), doc lap voi TaskApplicationStatus (Tasker tu ung tuyen) o tren.
const INVITE_STATUS_LABEL: Record<TaskerInviteStatus, string> = {
  PENDING: 'Chờ bạn phản hồi',
  ACCEPTED: 'Đã nhận lời mời',
  DECLINED: 'Đã từ chối',
  EXPIRED: 'Đã hết hạn',
}
const INVITE_STATUS_TONE: Record<TaskerInviteStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  PENDING: 'info',
  ACCEPTED: 'success',
  DECLINED: 'neutral',
  EXPIRED: 'neutral',
}

interface InviteRowProps {
  invite: MyInviteResponse
  onAccept: () => void
  onDecline: () => void
  processing: boolean
  /** Chua co tai khoan ngan hang VERIFIED - khoa nut Chap nhan (BE chan, xem useBankLinked). */
  bankMissing: boolean
}

/**
 * Mot the loi moi Poster chu dong gui (module Matching, UC09 mo rong - AI goi y Tasker, Poster
 * bam "Mời làm việc này" o SuggestedTaskersPanel) - truoc 2026-10-06 nam o 1 panel rieng phia
 * tren cac tab, nay gop chung vao danh sach the cong viec (tab "Đang ghép việc"/"Huỷ & từ chối",
 * xem TaskerJobsPage) theo dung mau tham khao nguoi dung gui: badge + dong meta + LifecycleTracker
 * giong het ApplicationRow, chi khac o banner moi (thay vi noi dung don ung tuyen day du) vi
 * MyInviteResponse khong co taskDescription/locationType/suppliesStatus. Chi con PENDING moi co
 * LifecycleTracker + banner Chap nhan/Tu choi - cac trang thai da ket thuc (DECLINED/EXPIRED,
 * hien o tab "Huy & tu choi") chi con Badge de xem lai. ACCEPTED (them 2026-10-06) khong tao
 * Booking/escrow that (xem TaskerInviteService.accept() ben BE, "Chua lam o vong nay") nen van
 * hien tam o day (khong co tab nao khac phu hop hon) voi badge rieng, khong co hanh dong gi them.
 * Bam the dieu huong sang /tim-viec/:taskId (trang duyet/chi tiet) - khong co applicationId that
 * nen khong mo duoc ApplicationDetailDialog.
 */
function InviteRow({ invite, onAccept, onDecline, processing, bankMissing }: InviteRowProps) {
  const navigate = useNavigate()
  const pending = invite.status === 'PENDING'
  const ended = invite.status === 'DECLINED' || invite.status === 'EXPIRED'
  return (
    <Card
      tone={ended ? 'sunken' : 'plain'}
      interactive
      onClick={() => navigate(`/tim-viec/${invite.taskId}`)}
      padding="var(--sp-4) var(--sp-5)"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}
    >
      <div className="flex gap-4 items-start">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Badge tone={pending ? 'success' : INVITE_STATUS_TONE[invite.status]}>
            {pending ? 'Đang ghép việc' : INVITE_STATUS_LABEL[invite.status]}
          </Badge>
          <strong style={{ display: 'block', marginTop: 6, fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.35 }}>
            {invite.taskTitle}
          </strong>
          <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1"><Icon name={CATEGORY_ICON_BY_NAME[invite.categoryName] ?? 'wrench'} size={15} />{invite.categoryName}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Icon name="clock" size={15} />
              {invite.taskScheduledAt ? formatWeekdayTime(invite.taskScheduledAt) : 'Thời gian thoả thuận'}
            </span>
            <span>·</span>
            <span>Bạn được mời</span>
          </div>
        </div>
        <div style={{ flex: '0 0 auto' }}>
          {invite.taskBudgetAmount != null
            ? <MoneyAmount value={invite.taskBudgetAmount} size="md" label="Ngân sách" style={{ alignItems: 'flex-end' }} />
            : (
                <div className="flex flex-col" style={{ alignItems: 'flex-end' }}>
                  <span className="tc-label" style={{ fontSize: 'var(--fs-label)' }}>Ngân sách</span>
                  <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-muted)' }}>Thoả thuận</span>
                </div>
              )}
        </div>
        <Icon name="chevron-right" size={20} style={{ alignSelf: 'center', flexShrink: 0, color: 'var(--text-faint)' }} />
      </div>

      {pending && (
        <div style={{ overflowX: 'auto' }}>
          <JobLifecycleTracker current={1} style={{ minWidth: 420 }} />
        </div>
      )}

      {pending && (
        <Alert
          tone="info"
          icon="mail"
          title={`${invite.posterName ?? 'Người đăng việc'} mời bạn nhận việc này.`}
          action={(
            <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
              <Button size="sm" icon="check" disabled={processing || bankMissing} title={bankMissing ? BANK_MISSING_HINT : undefined} onClick={onAccept}>
                {processing ? 'Đang xử lý…' : 'Chấp nhận'}
              </Button>
              <Button variant="secondary" size="sm" icon="x" disabled={processing} onClick={onDecline}>Từ chối</Button>
            </div>
          )}
        />
      )}
    </Card>
  )
}

type JobTab = 'matching' | 'needsAction' | 'accepted' | 'done' | 'ended'
type EndedReason = 'all' | 'declined' | 'withdrawn' | 'cancelled' | 'admin' | 'invite'

/**
 * Viec ban da nhan (UC10/UC11, phan xem sau khi ung tuyen) - Tasker. Du lieu that qua
 * getMyApplications() + getMyInvites() (module Task + module Matching). Chi role TASKER vao duoc.
 *
 * LAM LAI 2026-10-06 (yeu cau nguoi dung, mirror bo cuc "Viec cua toi" ben Poster -
 * MyTasksPage.tsx) - doi tu 5 tab cu (Can ban xu ly/Da nhan/Cho xac nhan/Dang hoi them/Huy & tu
 * choi) sang 5 tab moi:
 *   - "Đang ghép việc": gop PENDING/INQUIRING/INVITED (chua duoc chon, truoc day la 2 tab rieng
 *     "Cho xac nhan"/"Dang hoi them") LAN loi moi module Matching con PENDING (truoc day o 1
 *     panel rieng phia tren, nay la the trong cung danh sach - xem InviteRow) thanh 1 tab duy
 *     nhat, phan biet nhau bang dong meta ("Đã ứng tuyển"/"Đang hỏi thêm"/"Bạn được mời") thay vi
 *     badge rieng (xem applicationStatusBadge) - mirror cach Poster doi badge OPEN thanh
 *     "Đang ghép việc".
 *   - "Cần bạn xử lý": giu nguyen NEEDS_RECONFIRM/TIME_CHANGED_NEEDS_RECONFIRM (chua booking) +
 *     MO RONG (yeu cau nguoi dung) sang viec DA nhan ma Poster vua de xuat doi lich lam viec qua
 *     RESCHEDULE_PROPOSAL, Tasker chua tra loi (pendingRescheduleProposedTime, xem
 *     taskerAcceptedNeedsAction) - tin nhan chat thuong khong tinh. 1 viec vi vay co the vua thuoc
 *     "Đã nhận" vua thuoc tab nay.
 *   - "Đã nhận": rieng cac booking DANG chay (taskStatus ASSIGNED) - tach khoi "Đã xong" (xem
 *     duoi), 2 tab nay loai tru nhau vi cung dua tren taskStatus.
 *   - "Đã xong" (tab moi): booking co taskStatus COMPLETED/CLOSED - truoc day nam chung trong
 *     "Da nhan", khong tach duoc.
 *   - "Huỷ & từ chối": giu nguyen 5 chip loc ly do nhu cu (yeu cau nguoi dung: khong tach thanh 2
 *     tab rieng), MO RONG them loi mơi DECLINED/EXPIRED (chip "invite") lam the rieng.
 * Nut "Vào việc" tren ApplicationRow dieu huong sang /tim-viec/:taskId (TaskerJobDetailPage.tsx)
 * thay vi mo dialog tai cho - ApplicationDetailDialog van giu lai va export vi InboxPage.tsx con
 * dung. Moi the cong viec (ApplicationRow/InviteRow) co LifecycleTracker 6 buoc dung nguyen component
 * DS, xem applicationLifecycleStep.
 */
/**
 * The thu nhap ben rail "Viec cua toi" cua Tasker (2026-11-09, yeu cau nguoi dung) - thay the "Thu nhap" chi
 * co cau dan + nut, them 3 dong so lieu that (mau "Thu nhap theo trang thai"):
 *   - "He thong dang giu cho ban": OverviewSummary.heldAsTasker - BE da tru phi nen tang tung hold (lam tron
 *     xuong phi, xem PaymentFacadeImpl.sumHeldAmountAsTasker), CUNG so voi the cung ten o Tong quan.
 *   - "Cho thanh toan": viec dang ASSIGNED ma booking AWAITING_CONFIRMATION (Tasker da bao xong, cho Poster xac
 *     nhan hoan tat), cong gia chot (agreedPriceAmount, khong co thi ngan sach) SAU phi - cung cong thuc lam
 *     tron voi BE de khop so thuc nhan. Chua gom chi phi phat sinh da duyet (MyApplicationResponse khong co).
 *   - "Phi nen tang can nop": tong cac nghia vu phi CHUA nop (PENDING/OVERDUE) cua luong tra tien mat truc
 *     tiep, tu getMyPlatformFeeObligations() - trang da tai san cho banner nhac no.
 * platformFeeRate null (chua tai duoc tham so) -> "Cho thanh toan" hien "—" thay vi so chua tru phi.
 */
function TaskerIncomeCard({ applications, feeObligations, heldAsTasker, platformFeeRate, onOpenEarnings }: {
  applications: MyApplicationResponse[] | null
  feeObligations: MyPlatformFeeObligation[] | null
  heldAsTasker: number | null
  platformFeeRate: number | null
  onOpenEarnings: () => void
}) {
  const awaiting = useMemo(() => {
    const list = (applications ?? []).filter((a) => a.hasBooking && a.taskStatus === 'ASSIGNED' && a.bookingStatus === 'AWAITING_CONFIRMATION')
    const net = platformFeeRate == null ? null : list.reduce((sum, a) => {
      const base = a.agreedPriceAmount ?? a.taskBudgetAmount ?? 0
      return sum + base - Math.floor(base * platformFeeRate)
    }, 0)
    return { count: list.length, net }
  }, [applications, platformFeeRate])
  const feeDue = useMemo(() => {
    const list = feeObligations ?? []
    return { count: list.length, amount: list.reduce((sum, o) => sum + o.amount, 0), overdue: list.some((o) => o.status === 'OVERDUE') }
  }, [feeObligations])

  return (
    <Card tone="money" padding="var(--sp-5)">
      <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Thu nhập theo trạng thái</div>
      <DataRow label="Hệ thống đang giữ cho bạn" value={heldAsTasker != null ? formatVnd(heldAsTasker) : '—'} numeric strong />
      <DataRow
        label={awaiting.count > 0 ? `Chờ Poster thanh toán (${awaiting.count} việc)` : 'Chờ Poster thanh toán'}
        value={applications && awaiting.net != null ? formatVnd(awaiting.net) : '—'}
        numeric
      />
      <DataRow
        label={feeDue.overdue ? `Phí nền tảng cần nộp (${feeDue.count}, có khoản quá hạn)` : feeDue.count > 0 ? `Phí nền tảng cần nộp (${feeDue.count})` : 'Phí nền tảng cần nộp'}
        value={feeObligations ? formatVnd(feeDue.amount) : '—'}
        numeric
        style={{ borderBottom: 'none' }}
      />
      <p style={{ margin: 'var(--sp-2) 0 0', fontSize: 'var(--fs-xs)', lineHeight: 1.5, color: 'var(--text-muted)' }}>
        Số tiền đã trừ phí nền tảng. Tiền công tự chuyển về ngân hàng ngay khi người đăng xác nhận hoàn tất. Việc trả tiền trực tiếp thì bạn tự nộp phí nền tảng cho TaskConnect.
      </p>
      <Button block variant="money" size="sm" icon="hand-coins" style={{ marginTop: 'var(--sp-3)' }} onClick={onOpenEarnings}>Xem thu nhập</Button>
    </Card>
  )
}

// Loai push lam doi danh sach don/loi moi cua Tasker (xem useNotificationRefresh o trong TaskerJobsPage).
const JOBS_REFRESH_TYPES = new Set<NotificationType>([
  'TASKER_INVITE_RECEIVED', 'TASK_ASSIGNED', 'TASK_CANCELLED', 'TASK_EXPIRED', 'TASK_OVERDUE_APPLICANT', 'TASK_TIME_CHANGED_NEEDS_RECONFIRM',
  'TASK_APPLICATION_REJECTED', 'TASK_APPLICATION_REJECTED_AUTO', 'TASK_APPLICATION_REJECTED_BY_ADMIN',
  'BOOKING_COMPLETED', 'PAYMENT_RELEASED', 'TASK_CLOSED',
])

export function TaskerJobsPage() {
  const navigate = useNavigate()
  const [applications, setApplications] = useState<MyApplicationResponse[] | null>(null)
  const [invites, setInvites] = useState<MyInviteResponse[] | null>(null)
  const [feeObligations, setFeeObligations] = useState<MyPlatformFeeObligation[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const { bankMissing } = useBankLinked()
  const [tab, setTab] = useState<JobTab>('matching')
  const [endedReason, setEndedReason] = useState<EndedReason>('all')
  const [q, setQ] = useState('')
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null)
  // Xac nhan truoc khi rut ung tuyen (yeu cau nguoi dung 2026-10-06) - hanh dong huy khong dao
  // nguoc duoc, nen can 1 buoc xac nhan truoc khi goi withdrawApplication() that.
  const [withdrawConfirmTarget, setWithdrawConfirmTarget] = useState<MyApplicationResponse | null>(null)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const { guard: guardScheduleConflict, dialog: scheduleConflictDialog } = useScheduleConflictGuard()
  // Dang xu ly Chap nhan/Tu choi 1 loi moi (InviteRow) - 1 bien chung vi chi 1 the xu ly tai 1 thoi diem.
  const [inviteProcessingId, setInviteProcessingId] = useState<string | null>(null)
  // Ty le phi nen tang doc tu /system-parameters (khong hardcode) - dung de hien "Ban nhan duoc"
  // (sau khi tru phi) o rail phai tung dong ApplicationRow. null cho den khi tai xong.
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)
  // Cua so trung gio (phut) doc tu /system-parameters - dung cho banner "sat gio nhau", null cho den khi tai xong.
  const [conflictWindowMinutes, setConflictWindowMinutes] = useState<number | null>(null)

  // Tong tien he thong dang giu cho Tasker (da tru phi, module Payment) - null khi chua tai/loi, the thu nhap hien "—".
  const [heldAsTasker, setHeldAsTasker] = useState<number | null>(null)

  // Tai lai danh sach don ung tuyen + tong tien dang giu (2 so nay doi cung luc khi booking doi trang thai/giai ngan).
  const refreshApplications = () => {
    getMyApplications()
      .then(setApplications)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách việc đã ứng tuyển.'))
    getOverviewSummary()
      .then((summary) => setHeldAsTasker(summary.heldAsTasker))
      .catch(() => setHeldAsTasker(null))
  }
  useEffect(refreshApplications, [])

  useEffect(() => {
    getSystemParameters()
      .then((params) => {
        setPlatformFeeRate(params.platformFeeRate)
        setConflictWindowMinutes(params.bookingConflictWindowMinutes)
      })
      .catch(() => { /* giu null, ApplicationRow fallback ve nhan "Ngan sach" khi chua tai duoc */ })
  }, [])

  const refreshInvites = () => {
    getMyInvites()
      .then(setInvites)
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách lời mời.'))
  }
  useEffect(refreshInvites, [])

  // Nghia vu phi nen tang chua nop (luong tra tien mat) - loi API khong chan ca trang, chi mat dong nhac.
  const refreshFeeObligations = () => {
    getMyPlatformFeeObligations().then(setFeeObligations).catch(() => setFeeObligations([]))
  }
  useEffect(refreshFeeObligations, [])

  // Co thay doi lam doi danh sach "Viec cua toi" luc Tasker dang mo san trang (WebSocket, xem
  // useAppShellSocket.ts): nhan loi moi moi, duoc chon, bi tu choi/huy, doi gio, chi phi phat sinh... -
  // tu tai lai ca don lan loi moi, khong bat F5 (2026-10-28).
  useNotificationRefresh(JOBS_REFRESH_TYPES, () => { refreshApplications(); refreshInvites(); refreshFeeObligations() })

  // Don UNG VIEN THANG cua UC11 "Chon nguoi nay" GIU NGUYEN status=PENDING (xem Javadoc
  // TaskApplicationService.confirm() ben BE) - hasBooking moi la tin hieu dung "da duoc chon",
  // khong the chi dua vao status=ACCEPTED (gia tri legacy, khong con code path nao set nua).
  const accepted = useMemo(() => (applications ?? []).filter((a) => a.status === 'ACCEPTED' || a.hasBooking), [applications])
  // Tach "Da nhan" (dang chay) voi "Da xong" (hoan tat) theo taskStatus - 2 tab nay loai tru
  // nhau (yeu cau nguoi dung 2026-10-06).
  const acceptedOngoing = useMemo(
    () => accepted.filter((a) => a.taskStatus !== 'COMPLETED' && a.taskStatus !== 'CLOSED'),
    [accepted],
  )
  const done = useMemo(
    () => accepted.filter((a) => a.taskStatus === 'COMPLETED' || a.taskStatus === 'CLOSED'),
    [accepted],
  )
  // "Dang ghep viec" - don chua duoc chon (PENDING/INQUIRING/INVITED/NEEDS_RECONFIRM/
  // TIME_CHANGED_NEEDS_RECONFIRM, viec con OPEN), gop ca loi moi PENDING cua module Matching
  // (truoc day o panel rieng - xem doc comment TaskerJobsPage).
  const matchingApplications = useMemo(
    () => (applications ?? []).filter((a) => !a.hasBooking && a.taskStatus === 'OPEN' && (
      a.status === 'PENDING' || a.status === 'INQUIRING' || a.status === 'INVITED'
      || a.status === 'NEEDS_RECONFIRM' || a.status === 'TIME_CHANGED_NEEDS_RECONFIRM'
    )),
    [applications],
  )
  // PENDING can cua Tasker tra loi; ACCEPTED (them 2026-10-06) khong tao Booking/escrow that
  // (xem TaskerInviteService.accept() ben BE, "Chua lam o vong nay") nen khong co don ung tuyen
  // nao dai dien cho no trong getMyApplications() (externalInviteRef bi loc khoi listMyApplications)
  // - van giu hien o day (chi badge, khong lifecycle/hanh dong) de khong "mat tich" khoi "Viec cua
  // toi" sau khi Tasker da bam Chap nhan, dong bo voi hanh vi cu cua InvitesPanel (hien moi trang
  // thai, khong loc rieng).
  const matchingInvites = useMemo(() => (invites ?? []).filter((i) => i.status === 'PENDING' || i.status === 'ACCEPTED'), [invites])
  // Don dang can Tasker tu lam gi do de khong mat viec: xac nhan lai gio moi (UC07 Tier 3) hoac
  // ung tuyen lai (gia tri NEEDS_RECONFIRM cu, hau nhu khong con code path nao set nua nhung van
  // giu trong enum - xem comment TaskApplicationStatus.java). MO RONG 2026-10-06 (yeu cau nguoi
  // dung), DOI 2026-10-27: viec DA nhan ma Poster de xuat doi gio lam viec, Tasker chua tra loi,
  // cung thuoc tab nay - xem taskerAcceptedNeedsAction (khong con dua vao chat needsResponse, tin
  // nhan thuong khong tinh).
  // 2026-11-08: viec tra tien mat con no phi nen tang cung thuoc tab nay (xem taskerFeeObligationOf).
  // Danh sach day du de hien the - dung CHUNG taskerNeedsActionApplications() voi taskerNeedsActionCount()
  // cua badge nav (AppShell.tsx) nen so luong luon khop.
  const needsActionAll = useMemo(
    () => taskerNeedsActionApplications(applications ?? [], feeObligations ?? []),
    [applications, feeObligations],
  )
  // Don da ket thuc khong con hoat dong - tap hop day du hon isApplicationDimmed() (mo rong
  // them REJECTED_AUTO/DECLINED/INVITE_EXPIRED/CANCELLED), dung rieng cho tab "Huy & tu choi".
  const ended = useMemo(
    () => (applications ?? []).filter((a) => ['WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'CANCELLED'].includes(a.status)
      || a.taskStatus === 'REJECTED' || a.taskStatus === 'CANCELLED' || a.taskStatus === 'EXPIRED'),
    [applications],
  )
  const endedInvites = useMemo(() => (invites ?? []).filter((i) => i.status === 'DECLINED' || i.status === 'EXPIRED'), [invites])
  const ENDED_REASON_CHIPS: { value: EndedReason; label: string }[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'declined', label: 'Không được chọn' },
    { value: 'withdrawn', label: 'Đã rút' },
    { value: 'cancelled', label: 'Việc bị huỷ' },
    { value: 'admin', label: 'Admin từ chối' },
    { value: 'invite', label: 'Lời mời hết hạn' },
  ]
  const matchesEndedReason = (a: MyApplicationResponse, reason: EndedReason) => {
    if (reason === 'all') return true
    if (reason === 'declined') return a.status === 'REJECTED' || a.status === 'REJECTED_AUTO'
    if (reason === 'withdrawn') return a.status === 'WITHDRAWN'
    // taskStatus=CANCELLED chi tinh la "Viec bi huy" khi don nay chua bi tu choi rieng (REJECTED/
    // REJECTED_AUTO) - neu khong, don da-bi-tu-choi se lot vao ca 2 chip (yeu cau nguoi dung 2026-10-06).
    if (reason === 'cancelled') return a.status !== 'REJECTED' && a.status !== 'REJECTED_AUTO'
      && (a.status === 'CANCELLED' || a.taskStatus === 'CANCELLED' || a.taskStatus === 'EXPIRED')
    if (reason === 'admin') return a.taskStatus === 'REJECTED'
    return a.status === 'DECLINED' || a.status === 'INVITE_EXPIRED'
  }
  const shownApplicationsByTab = tab === 'needsAction' ? needsActionAll
    : tab === 'accepted' ? acceptedOngoing
    : tab === 'done' ? done
    : tab === 'matching' ? matchingApplications
    : ended.filter((a) => matchesEndedReason(a, endedReason))
  const filteredApplications = q.trim()
    ? shownApplicationsByTab.filter((a) => a.taskTitle.toLowerCase().includes(q.trim().toLowerCase()))
    : shownApplicationsByTab
  // Loi moi hien o cung danh sach chi o 2 tab co the chua loi moi (matching/ended) - cac tab con
  // lai (can xu ly/da nhan/da xong) luon chi co don ung tuyen that (invite PENDING khong co
  // hasBooking/needsResponse, ACCEPTED khong tao booking that - xem doc comment InviteRow).
  const shownInvitesByTab = tab === 'matching' ? matchingInvites
    : tab === 'ended' && (endedReason === 'all' || endedReason === 'invite') ? endedInvites
    : []
  const filteredInvites = q.trim()
    ? shownInvitesByTab.filter((i) => i.taskTitle.toLowerCase().includes(q.trim().toLowerCase()))
    : shownInvitesByTab
  // Day don da ket thuc xuong cuoi danh sach (vo hai trong tab "ended" vi ca danh sach deu
  // dimmed, nhung giu de khong phai re nhanh rieng) - giu nguyen thu tu tuong doi trong tung
  // nhom (Array.prototype.sort on dinh tu ES2019).
  const shownApplications = [...filteredApplications].sort((a, b) => Number(isApplicationDimmed(a)) - Number(isApplicationDimmed(b)))
  // Danh sach the hien thi cua tab hien tai - gop don ung tuyen + loi moi thanh 1 mang (chi 2 tab
  // "matching"/"ended" thuc su co loi moi, cac tab con lai filteredInvites luon rong - xem
  // shownInvitesByTab). Sap theo createdAt moi nhat truoc cho 2 tab do (khong co khai niem "dimmed"
  // can uu tien o day); cac tab khac giu nguyen thu tu cua shownApplications (da sap dimmed-cuoi).
  const matchingOrEndedTab = tab === 'matching' || tab === 'ended'
  const combinedItems: Array<{ kind: 'application'; data: MyApplicationResponse } | { kind: 'invite'; data: MyInviteResponse }> = [
    ...shownApplications.map((data) => ({ kind: 'application' as const, data })),
    ...filteredInvites.map((data) => ({ kind: 'invite' as const, data })),
  ]
  if (matchingOrEndedTab) {
    combinedItems.sort((x, y) => new Date(y.data.createdAt).getTime() - new Date(x.data.createdAt).getTime())
  }

  /** Rut mot don dang PENDING - dung lai withdrawApplication() da co san cho man Hoi them, chi khac o tab hien thi. */
  const handleWithdraw = (application: MyApplicationResponse) => {
    setWithdrawConfirmTarget(null)
    setWithdrawingId(application.applicationId)
    withdrawApplication(application.taskId, application.applicationId)
      .then((updated) => {
        setApplications((prev) => prev?.map((a) => (a.applicationId === updated.id ? { ...a, status: updated.status } : a)) ?? null)
        useToastStore.getState().pushToast('success', 'Đã rút ứng tuyển.')
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Rút ứng tuyển thất bại, thử lại sau.'))
      .finally(() => setWithdrawingId(null))
  }

  /** Chuyen thang 1 don dang INQUIRING (the "Dang hoi them") thanh PENDING - xem Javadoc TaskApplicationService.applyFromInquiry() o BE. */
  const handleApplyFromInquiry = (application: MyApplicationResponse) => {
    // Canh bao mem trung gio truoc khi chuyen don INQUIRING -> PENDING (xem useScheduleConflictGuard).
    guardScheduleConflict(application.taskId, () => {
      setApplyingId(application.applicationId)
      applyFromInquiry(application.taskId, application.applicationId)
        .then((updated) => {
          setApplications((prev) => prev?.map((a) => (a.applicationId === updated.id ? { ...a, status: updated.status } : a)) ?? null)
          useToastStore.getState().pushToast('success', 'Đã gửi ứng tuyển.')
        })
        .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Gửi ứng tuyển thất bại, thử lại sau.'))
        .finally(() => setApplyingId(null))
    })
  }

  /** Tasker chap nhan 1 loi moi (module Matching) - gop vao the InviteRow trong danh sach chung. */
  const handleAcceptInvite = (invite: MyInviteResponse) => {
    setInviteProcessingId(invite.inviteId)
    acceptInvite(invite.taskId, invite.inviteId)
      .then(() => {
        useToastStore.getState().pushToast('success', `Đã nhận lời mời cho việc "${invite.taskTitle}".`)
        refreshInvites()
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Chấp nhận lời mời thất bại, thử lại sau.'))
      .finally(() => setInviteProcessingId(null))
  }

  /** Tasker tu choi 1 loi moi (module Matching). */
  const handleDeclineInvite = (invite: MyInviteResponse) => {
    setInviteProcessingId(invite.inviteId)
    declineInvite(invite.taskId, invite.inviteId)
      .then(() => {
        useToastStore.getState().pushToast('success', 'Đã từ chối lời mời này.')
        refreshInvites()
      })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Từ chối lời mời thất bại, thử lại sau.'))
      .finally(() => setInviteProcessingId(null))
  }

  const clashes = useMemo(() => findScheduleClashes(acceptedOngoing, conflictWindowMinutes), [acceptedOngoing, conflictWindowMinutes])

  const upcoming = useMemo(() => {
    const now = Date.now()
    return acceptedOngoing
      .filter((a) => a.taskScheduledAt && new Date(a.taskScheduledAt).getTime() > now)
      .sort((a, b) => new Date(a.taskScheduledAt!).getTime() - new Date(b.taskScheduledAt!).getTime())
      .slice(0, 5)
  }, [acceptedOngoing])

  return (
    <AppShell
      navValue="jobs"
      title="Việc của tôi"
      subtitle={`${matchingApplications.length + matchingInvites.length} việc đang ghép việc · ${acceptedOngoing.length} việc đã nhận`}
      actions={<Button icon="layout-list" onClick={() => navigate('/tim-viec')}>Tìm việc mới</Button>}
    >
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div className="tc-cols-main-side" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
        <div className="flex flex-col gap-5">
          {/* Da bo 3 the thong ke tren thanh tab (so trung hoan toan voi so dem tren tab, the "Can ban
              xu ly" con dung sai tone money) - 2026-11-04, yeu cau nguoi dung. Dong giai thich cua the
              "Can ban xu ly" chuyen xuong EmptyState cua tab do. Dong bo voi MyTasksPage.tsx. */}
          {clashes.map((clash) => (
            <Alert
              key={`${clash.first.applicationId}-${clash.second.applicationId}`}
              tone="warning"
              title="Hai việc đã nhận sát giờ nhau"
            >
              <strong>{clash.first.taskTitle}</strong> và <strong>{clash.second.taskTitle}</strong> cách nhau chỉ{' '}
              {clash.gapMinutes < 0 ? 'trùng giờ' : `${clash.gapMinutes} phút`}. Nhắn tin với người đăng việc để sắp xếp lại lịch.
            </Alert>
          ))}

          <div className="tc-tabs-scroll">
            {/* Chi 3 tab viec dang chay hien so dem (ke ca 0); "Da xong"/"Huy & tu choi" la lich su,
                bo so dem (2026-11-04, yeu cau nguoi dung). Dong bo voi TaskerMyJobsScreen.tsx (mobile)
                va MyTasksPage.tsx (Poster). */}
            <Tabs
              value={tab}
              onChange={(v) => setTab(v as JobTab)}
              tabs={[
                { value: 'matching', label: 'Đang ghép việc', count: matchingApplications.length + matchingInvites.length },
                { value: 'needsAction', label: 'Cần bạn xử lý', count: needsActionAll.length },
                { value: 'accepted', label: 'Đã nhận', count: acceptedOngoing.length },
                { value: 'done', label: 'Đã xong' },
                { value: 'ended', label: 'Huỷ & từ chối' },
              ]}
            />
          </div>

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

          {bankMissing && (invites?.some((i) => i.status === 'PENDING') || applications?.some((a) => a.status === 'INQUIRING' && a.taskStatus === 'OPEN')) && (
            <BankLinkNotice title="Cần liên kết tài khoản ngân hàng để ứng tuyển hoặc nhận lời mời" />
          )}

          <div className="flex flex-col gap-4">
            {combinedItems.map((item) => (
              item.kind === 'application' ? (
                <ApplicationRow
                  key={item.data.applicationId}
                  application={item.data}
                  platformFeeRate={platformFeeRate}
                  onWithdraw={() => setWithdrawConfirmTarget(item.data)}
                  withdrawing={withdrawingId === item.data.applicationId}
                  onApplyFromInquiry={() => handleApplyFromInquiry(item.data)}
                  applying={applyingId === item.data.applicationId}
                  bankMissing={bankMissing}
                  feeObligation={taskerFeeObligationOf(item.data, feeObligations ?? [])}
                />
              ) : (
                <InviteRow
                  key={item.data.inviteId}
                  invite={item.data}
                  onAccept={() => handleAcceptInvite(item.data)}
                  onDecline={() => handleDeclineInvite(item.data)}
                  processing={inviteProcessingId === item.data.inviteId}
                  bankMissing={bankMissing}
                />
              )
            ))}
            {applications != null && invites != null && combinedItems.length === 0 && (
              <EmptyState icon="layout-list" title="Chưa có việc nào ở đây" action={<Button icon="layout-list" onClick={() => navigate('/tim-viec')}>Tìm việc mới</Button>}>
                {tab === 'needsAction' ? 'Việc cần bạn xác nhận lại thay đổi (giờ hoặc giá), đồng ý đổi giờ hoặc nộp phí nền tảng sẽ hiện ở đây.' : undefined}
              </EmptyState>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5" style={{ position: 'sticky', top: 'var(--sp-5)' }}>
          <Card padding="var(--sp-5)">
            <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>Lịch việc sắp tới</div>
            {upcoming.length === 0 && (
              <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có việc nào đặt thời gian sắp tới.</p>
            )}
            {upcoming.map((application) => (
              <div key={application.applicationId} style={{ display: 'flex', gap: 'var(--sp-3)', padding: 'var(--sp-3) 0', borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}>
                <div className="tc-num" style={{ flex: '0 0 auto', fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--teal-700)' }}>
                  {formatWeekdayTime(application.taskScheduledAt!)}
                </div>
                <div style={{ flex: 1, fontSize: 'var(--fs-sm)', lineHeight: 1.4 }}>{application.taskTitle}</div>
              </div>
            ))}
          </Card>

          <TaskerIncomeCard
            applications={applications}
            feeObligations={feeObligations}
            heldAsTasker={heldAsTasker}
            platformFeeRate={platformFeeRate}
            onOpenEarnings={() => navigate('/thu-nhap')}
          />

          <Alert tone="info" title="Nhận nhiều việc không làm tăng thứ hạng">
            Xếp hạng dựa trên tỷ lệ hoàn tất và đúng giờ. Nhận quá tay rồi huỷ sẽ làm giảm điểm.
          </Alert>

          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Mỗi việc có một trang riêng: tin nhắn với người đăng việc, chi phí phát sinh, tiền lưu trên hệ thống và lịch sử giá đều nằm trong trang đó. Bấm vào một việc để mở.
          </p>
        </div>
      </div>

      {scheduleConflictDialog}

      {withdrawConfirmTarget && (
        <DialogViewport>
          <Dialog
            title="Rút ứng tuyển việc này?"
            subtitle="Người đăng việc sẽ không còn thấy bạn trong danh sách ứng viên. Bạn có thể ứng tuyển lại nếu việc vẫn đang mở."
            onClose={() => setWithdrawConfirmTarget(null)}
            footer={(
              <>
                <Button variant="secondary" style={{ flex: 1 }} onClick={() => setWithdrawConfirmTarget(null)} disabled={withdrawingId != null}>Đóng</Button>
                <Button variant="danger" style={{ flex: 1 }} disabled={withdrawingId != null} onClick={() => handleWithdraw(withdrawConfirmTarget)}>
                  {withdrawingId === withdrawConfirmTarget.applicationId ? 'Đang rút…' : 'Rút ứng tuyển'}
                </Button>
              </>
            )}
          />
        </DialogViewport>
      )}
    </AppShell>
  )
}

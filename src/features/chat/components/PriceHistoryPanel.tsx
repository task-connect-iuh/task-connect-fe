import { useEffect, useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Card } from '@ds/components/core/Card'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { ApiError } from '../../../api/client.ts'
import { getExtraCostSummary, getPriceHistory } from '../../../api/tasks.ts'
import type { ExtraCostBatch, TaskPriceHistoryEntryResponse } from '../../../api/tasks.ts'
import { formatChatTime, formatVnd } from '../chatFormat.ts'

interface PriceHistoryPanelProps {
  applicationId: string
}

// Khop nhan/mau voi ExtraCostBatchCard.tsx (khung chat) de 1 batch hien NHAT QUAN du xem o dau -
// chi lay 2 trang thai APPROVED/PENDING (xem Javadoc extraCostBatches ben duoi, KHONG doi BE de
// lay them REJECTED/WITHDRAWN - quyet dinh nguoi dung 2026-10-14, giu dung pham vi getExtraCostSummary() co san).
const EXTRA_COST_STATUS_BADGE: Record<'APPROVED' | 'PENDING', { tone: 'warning' | 'success'; icon: string; label: string }> = {
  PENDING: { tone: 'warning', icon: 'clock', label: 'Chờ duyệt' },
  APPROVED: { tone: 'success', icon: 'check', label: 'Đã đồng ý' },
}

type HistoryItem =
  | { kind: 'price'; at: string; entry: TaskPriceHistoryEntryResponse }
  | { kind: 'extraCost'; at: string; batch: ExtraCostBatch }

/**
 * Lich su gia day du (chi ghi them) cua 1 application - dung ca o man "Ung vien & chot gia"
 * (Poster) lan khung chat/chi tiet don (Tasker), dung GET /tasks/applications/{id}/price-history.
 * Sua 2026-09-21: truoc day chi suy "Da dong y"/"Chua duoc dong y" tu acceptedAt, khien 1 de xuat
 * DA BI TU CHOI (vd 123.000d) hien giong het 1 de xuat con THAT SU dang cho quyet dinh (vd
 * 150.000d) - gay hieu lam trung lap. Gio doc them field status (ProposalStatus tu
 * chat_messages.proposal_status, xem BE ChatFacade.findProposalStatusesByPriceHistoryIds) de
 * hien dung 4 trang thai: PROPOSED = con cho, ACCEPTED = da dong y, REJECTED = bi doi phuong Tu
 * choi, WITHDRAWN = chinh nguoi de xuat Thu hoi (2 gia tri sau tach rieng tu 2026-10-12, truoc do
 * dung chung REJECTED nen phai dat nhan trung "Đã từ chối" cho ca 2 - gio phan biet dung).
 * Them 2026-10-14 (yeu cau nguoi dung): gop them cac batch "Chi phi phat sinh" (APPROVED/PENDING,
 * qua getExtraCostSummary()) vao chung 1 dong thoi gian voi de xuat gia - CHI hien thi canh nhau
 * theo thoi gian, KHONG cong don so tien, vi day la 2 co che hoan toan doc lap (xem Javadoc
 * TaskExtraCostService). Batch REJECTED/WITHDRAWN KHONG hien o day vi getExtraCostSummary() khong
 * tra ve (quyet dinh nguoi dung: giu dung pham vi API co san, chua can sua BE).
 */
export function PriceHistoryPanel({ applicationId }: PriceHistoryPanelProps) {
  const [entries, setEntries] = useState<TaskPriceHistoryEntryResponse[] | null>(null)
  const [extraCostBatches, setExtraCostBatches] = useState<ExtraCostBatch[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setEntries(null)
    setExtraCostBatches(null)
    setError('')
    getPriceHistory(applicationId)
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co de xuat gia nao); neu
      // khong guard, "entries == null" o duoi se dung mai o trang thai "dang tai" (2026-12-01).
      .then((list) => setEntries(list ?? []))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được lịch sử giá.'))
    getExtraCostSummary(applicationId)
      .then((summary) => setExtraCostBatches(
        summary.paymentMethod === 'FULL_ESCROW'
          ? [...summary.approvedBatches, ...(summary.pendingBatch ? [summary.pendingBatch] : [])]
          : [],
      ))
      // Chua co booking (vd ung vien o TaskCandidatesPage, chua duoc chon) -> BOOKING_NOT_FOUND
      // (404) tu getSummary() - tinh huong binh thuong (chua the co chi phi phat sinh), khong
      // phai loi thuc su nen im lang coi nhu khong co khoan nao, KHONG chan hien lich su gia.
      .catch(() => setExtraCostBatches([]))
  }, [applicationId])

  if (error) return <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert>
  if (entries == null || extraCostBatches == null) {
    return <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
  }
  if (entries.length === 0 && extraCostBatches.length === 0) {
    return <EmptyState icon="history" title="Chưa có lần đổi giá nào">Số tiền chỉ ghi vào đây khi có một đề xuất giá hoặc chi phí phát sinh được gửi trong hội thoại.</EmptyState>
  }

  // Gop 2 nguon doc lap (de xuat gia + batch chi phi phat sinh) thanh 1 dong thoi gian duy nhat -
  // CHI hien thi canh nhau theo thu tu thoi gian, KHONG cong don so tien (2 co che tach biet, xem
  // Javadoc TaskExtraCostService). Tang dan giong thu tu entries co san tu BE.
  const items: HistoryItem[] = [
    ...entries.map((entry): HistoryItem => ({ kind: 'price', at: entry.createdAt, entry })),
    ...extraCostBatches.map((batch): HistoryItem => ({ kind: 'extraCost', at: batch.submittedAt, batch })),
  ].sort((a, b) => a.at.localeCompare(b.at))

  return (
    <div
      className="flex flex-col gap-3"
      style={{ maxHeight: '65vh', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}
    >
      {items.map((item) => item.kind === 'price' ? (
        <Card key={`price-${item.entry.id}`} padding="var(--sp-4)">
          <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 'var(--sp-2)' }}>
            <Badge tone="neutral">{item.entry.changeType === 'INITIAL_AGREEMENT' ? 'Thoả thuận ban đầu' : 'Phát sinh giữa chừng'}</Badge>
            {item.entry.status === 'ACCEPTED'
              ? <Badge tone="success" icon="check">Đã đồng ý</Badge>
              : item.entry.status === 'REJECTED'
                ? <Badge tone="danger" icon="x">Đã từ chối</Badge>
                : item.entry.status === 'WITHDRAWN'
                  ? <Badge tone="neutral" icon="undo-2">Đã thu hồi</Badge>
                  : <Badge tone="neutral" icon="clock">Chưa được đồng ý</Badge>}
          </div>
          <span className="tc-num" style={{ fontSize: 'var(--fs-amount-sm)', fontWeight: 'var(--fw-black)' }}>
            {formatVnd(item.entry.amount)}
          </span>
          {item.entry.note && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', marginTop: 4, lineHeight: 1.55 }}>{item.entry.note}</p>}
          <p className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)' }}>
            {item.entry.createdByName ?? 'Người dùng'} đề xuất {formatChatTime(item.entry.createdAt)}
            {item.entry.acceptedAt && ` · ${item.entry.acceptedByName ?? 'Đối phương'} đồng ý ${formatChatTime(item.entry.acceptedAt)}`}
          </p>
        </Card>
      ) : (
        <Card key={`extraCost-${item.batch.id}`} padding="var(--sp-4)">
          <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 'var(--sp-2)' }}>
            <Badge tone="neutral">Phát sinh #{item.batch.batchNo}</Badge>
            {(() => {
              const badge = EXTRA_COST_STATUS_BADGE[item.batch.status as 'APPROVED' | 'PENDING']
              return <Badge tone={badge.tone} icon={badge.icon}>{badge.label}</Badge>
            })()}
          </div>
          <div className="flex flex-col gap-1" style={{ marginBottom: 'var(--sp-2)' }}>
            {item.batch.items.map((costItem) => (
              <div key={costItem.id} className="flex items-center justify-between gap-2">
                <span style={{ fontSize: 'var(--fs-sm)' }}>{costItem.name}</span>
                <span className="tc-num" style={{ fontSize: 'var(--fs-sm)' }}>
                  +{formatVnd(costItem.minAmount)} – {formatVnd(costItem.maxAmount)}
                </span>
              </div>
            ))}
          </div>
          {/* Batch o day chi co the APPROVED/PENDING (xem Javadoc tren) - totalAmount LUON null
              cho den khi CONFIRMED, nen hien khoang gia totalMinAmount-totalMaxAmount thay vi so
              tien duy nhat (mo hinh khoang gia + xac nhan, 2026-10-31). */}
          <span className="tc-num" style={{ fontSize: 'var(--fs-amount-sm)', fontWeight: 'var(--fw-black)' }}>
            +{formatVnd(item.batch.totalMinAmount)} – {formatVnd(item.batch.totalMaxAmount)}
          </span>
          {item.batch.note && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', marginTop: 4, lineHeight: 1.55 }}>{item.batch.note}</p>}
          <p className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)' }}>
            {item.batch.submittedByName ?? 'Người dùng'} đăng {formatChatTime(item.batch.submittedAt)}
            {item.batch.reviewedAt && ` · ${item.batch.reviewedByName ?? 'Đối phương'} duyệt ${formatChatTime(item.batch.reviewedAt)}`}
          </p>
        </Card>
      ))}
    </div>
  )
}

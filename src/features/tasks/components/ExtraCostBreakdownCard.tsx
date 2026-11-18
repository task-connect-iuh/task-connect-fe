import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import type { ExtraCostMoneySummaryResponse } from '../../../api/tasks.ts'
import { formatVnd } from '../../chat/chatFormat.ts'

interface ExtraCostBreakdownCardProps {
  summary: ExtraCostMoneySummaryResponse
  // 'POSTER' thay vi dua vao ca ChatInboxItemResponse.viewerRole (InboxPage) lan goc nhin co dinh
  // cua Poster (MyTasksPage) - chi can biet dung goc nhin nao de quyet dinh hien nut Dong y/Tu
  // choi (Poster) hay Thu hoi (Tasker).
  viewerRole: 'POSTER' | 'TASKER'
  topUpBusy: boolean
  actionBusyBatchId: string | null
  // Rong (khong lam gi) khi KHONG co pendingBatch - MoneyRail van hien khoi "Dang cho duyet/xac
  // nhan gia" gop ca pendingBatch (PENDING) lan approvedBatches (APPROVED), nen can nut rieng mo
  // dung dialog "Xac nhan gia thuc te"/"Huy khoan nay" cho TUNG batch APPROVED (them 2026-10-31,
  // mo hinh khoang gia + xac nhan). Khong truyen (InboxPage da co nut nay ngay tren ExtraCostBatchCard
  // trong chat) thi an nhom nut nay o day, tranh trung lap.
  onOpenConfirmPrice?: (batchId: string) => void
  onOpenWithdrawReason?: (batchId: string) => void
  // false o InboxPage: khung chat da co rieng dong "Giá đã chốt"/"Chi phí chốt ban đầu" ngay
  // phia tren the nay roi (xem InboxPage.tsx), hien lai o day la trung lap thua (nguoi dung
  // bao cao 2026-10-03). MyTasksPage khong co dong tuong duong nao khac nen van can gia tri
  // mac dinh true o do.
  showFeeBaseRow?: boolean
  // true o PostAssignmentFlow phia Poster (2026-10-06, yeu cau nguoi dung): TaskDetailPage.tsx da
  // co the "Tong ban phai tra" rieng o sidebar voi dung breakdown nay (gia da chot/phat sinh da
  // dong y/tong), nen o day chi con can giu lai "Can nap them" + nut Nap va khoi pendingBatch -
  // an toan bo phan hien lai breakdown de khong trung lap. Mac dinh false, KHONG doi hanh vi cho
  // InboxPage.tsx/MyTasksPage.tsx (Poster) hay TaskerJobDetailPage.tsx (Tasker, khong co the
  // sidebar tuong duong nen van can thay day du o day).
  hideBreakdown?: boolean
  // true o PostAssignmentFlow phia Poster (2026-10-14, yeu cau nguoi dung): the "Bước tiếp theo"
  // phia tren da doi sang banner rieng "{Tasker} đề xuất thêm..." + nut "Xem & duyệt đề xuất" moi
  // luc co pendingBatch (xem PostAssignmentFlow.tsx), nen phan "CHI PHÍ PHÁT SINH · CHỜ DUYỆT" o
  // day thanh trung lap - an di, CHI phan nay (van giu nguyen "Cần thanh toán"/nut "Thanh toán" ben tren).
  // Mac dinh false, KHONG doi hanh vi InboxPage.tsx/MyTasksPage.tsx hay Tasker (khong co banner
  // tuong duong nao khac bao pending, van can thay day du o day).
  hidePendingBatch?: boolean
  // Co khi goi tu TaskDetailDialog (MyTasksPage.tsx, ngoai ngu canh chat): thay vi lap lai
  // Dong y/Tu choi/Thu hoi ngay trong dialog tinh, chi hien 1 nut dieu huong sang /tin-nhan de
  // thao tac dung cho trong hoi thoai co anh/ghi chu di kem (nguoi dung bao cao 2026-10-03).
  // Khong truyen (InboxPage.tsx, da la chinh man chat) thi giu nguyen hanh vi Dong y/Tu choi/
  // Thu hoi day du nhu truoc.
  onViewPendingInChat?: () => void
  // Hoi thoai da dong (InboxPage): chi xem so lieu, an nut Thanh toan va khoi "cho duyet" (khong con duyet duoc).
  readOnly?: boolean
  onTopUp: () => void
  onApprove: (batchId: string) => void
  onReject: (batchId: string) => void
  onWithdraw: (batchId: string) => void
}

/**
 * Phan "Chi phí chốt ban đầu + phát sinh đã đồng ý + tổng phải trả + cần nạp thêm + batch đang
 * chờ duyệt" cua 1 ExtraCostMoneySummaryResponse (quyet dinh nguoi dung 2026-10-02) - dung chung
 * giua InboxPage.tsx (khung chat) va MyTasksPage.tsx (TaskDetailDialog) de khong lap code 2 noi.
 *
 * <p>Addendum (quyet dinh nguoi dung 2026-10-15) - tu dung duoc cho CA 2 paymentMethod (truoc do
 * CHI FULL_ESCROW, FEE_ONLY_ESCROW bi an hoan toan o phia caller). Voi FEE_ONLY_ESCROW (luong
 * "tra tien mat"): khong con khai niem "da tam giu" (heldAmount luon = 0, khong co y nghia) va
 * deltaNeeded BE da ep ve 0 (xem TaskExtraCostService.buildSummary()) nen nut "Nap" khong bao gio
 * hien - thay vao do hien 1 dong ghi chu ngan giai thich khoan phat sinh da cong thang vao tien
 * mat, khong can nap qua he thong.
 */
export function ExtraCostBreakdownCard({
  summary, viewerRole, topUpBusy, actionBusyBatchId, onOpenConfirmPrice, onOpenWithdrawReason,
  showFeeBaseRow = true, hideBreakdown = false,
  hidePendingBatch = false, onViewPendingInChat, readOnly = false, onTopUp, onApprove, onReject, onWithdraw,
}: ExtraCostBreakdownCardProps) {
  const pendingBatch = summary.pendingBatch
  // Chi batch CONFIRMED moi tinh vao tong (mo hinh khoang gia + xac nhan, 2026-10-31) -
  // approvedBatches gio la "da duyet khoang gia, cho Tasker mua & xac nhan", gop voi pendingBatch
  // thanh khoi "dang cho" rieng (chua tinh tien), xem MoneyRail trong mock duyet.
  const confirmedItems = summary.confirmedBatches.flatMap((batch) => batch.items)
  const isCash = summary.paymentMethod === 'FEE_ONLY_ESCROW'

  return (
    <div style={{ marginTop: 'var(--sp-4)' }}>
      {!hideBreakdown && showFeeBaseRow && (
        <DataRow
          label={isCash ? 'Chi phí chốt ban đầu' : 'Chi phí chốt ban đầu · đã lưu trên hệ thống'}
          value={formatVnd(summary.feeBaseAmount)}
          numeric strong
        />
      )}
      {!hideBreakdown && (
        <div style={{ marginTop: 'var(--sp-3)' }}>
          <span className="tc-label" style={{ display: 'block', marginBottom: 'var(--sp-2)' }}>
            {confirmedItems.length > 0 ? `Phát sinh đã xác nhận · ${confirmedItems.length} khoản` : 'Chi phí phát sinh'}
          </span>
          {confirmedItems.length > 0 ? (
            confirmedItems.map((item) => (
              <DataRow key={item.id} label={item.name} value={`+${formatVnd(item.actualAmount ?? 0)}`} numeric />
            ))
          ) : (
            <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', margin: 0 }}>Không có</p>
          )}
          {confirmedItems.some((item) => item.receiptPhotoUrl) && (
            <div className="flex gap-2 flex-wrap" style={{ marginTop: 'var(--sp-2)' }}>
              {confirmedItems.filter((item) => item.receiptPhotoUrl).map((item) => (
                <a key={item.id} href={item.receiptPhotoUrl!} target="_blank" rel="noreferrer">
                  <img
                    src={item.receiptPhotoUrl!} alt={item.name}
                    style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 'var(--r-sm)' }}
                  />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      <div style={{ marginTop: 'var(--sp-3)', paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
        {!hideBreakdown && (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--sp-4)', padding: 'var(--sp-3) 0' }}>
              <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--amber-700)' }}>
                {isCash ? 'Tổng tiền mặt Poster phải đưa' : 'Tổng Poster phải trả'}
              </span>
              <MoneyAmount value={summary.requiredTotal} tone="money" size="md" />
            </div>
            <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-1)', marginBottom: 0 }}>
              {formatVnd(summary.feeBaseAmount)} ban đầu + {formatVnd(summary.confirmedExtraTotal)} phát sinh
            </p>
            {!isCash && <DataRow label="Đã lưu trên hệ thống" value={`−${formatVnd(summary.heldAmount)}`} numeric />}
          </>
        )}
        {isCash ? (
          !hideBreakdown && summary.confirmedExtraTotal > 0 && (
            <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 'var(--sp-2)', marginBottom: 0 }}>
              Việc này trả tiền mặt trực tiếp - khoản phát sinh đã cộng thẳng vào tổng tiền mặt ở trên, không cần thanh toán qua hệ thống.
            </p>
          )
        ) : (
          <>
            {/* Luon hien dong nay (ke ca khi = 0) de nguoi xem thay du ca chuoi Tong -> Da tam giu ->
                Can thanh toan, khong bi "cut cut" khi khong con no gi - nguoi dung bao cao 2026-10-03.
                Nut Thanh toan chi hien khi thuc su con no VA nguoi xem la Poster (nguoi duoc phep thanh toan). */}
            <DataRow label="Cần thanh toán" value={formatVnd(summary.deltaNeeded)} numeric strong />
            {summary.deltaNeeded > 0 && viewerRole === 'POSTER' && !readOnly && (
              <Button block icon="wallet" style={{ marginTop: 'var(--sp-2)' }} disabled={topUpBusy} onClick={onTopUp}>
                {topUpBusy ? 'Đang thanh toán…' : `Thanh toán ${formatVnd(summary.deltaNeeded)}`}
              </Button>
            )}
          </>
        )}
      </div>
      {pendingBatch && !hidePendingBatch && !readOnly && (
        <div style={{ marginTop: 'var(--sp-3)', paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="tc-label">Chi phí phát sinh · chờ duyệt</span>
            <Badge tone="warning" icon="clock">Chờ người đăng duyệt</Badge>
          </div>
          {onViewPendingInChat ? (
            <>
              <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', margin: 'var(--sp-2) 0 0' }}>
                Tasker đề nghị khoảng {formatVnd(pendingBatch.totalMinAmount)} – {formatVnd(pendingBatch.totalMaxAmount)}.
                Xem chi tiết từng khoản và duyệt ngay trong đoạn chat.
              </p>
              <Button block icon="message-circle" style={{ marginTop: 'var(--sp-3)' }} onClick={onViewPendingInChat}>
                Xem trong đoạn chat
              </Button>
            </>
          ) : (
            <>
              {pendingBatch.items.map((item) => (
                <DataRow key={item.id} label={item.name} value={`+${formatVnd(item.minAmount)} – ${formatVnd(item.maxAmount)}`} numeric />
              ))}
              {pendingBatch.note && (
                <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', margin: 'var(--sp-2) 0 0' }}>“{pendingBatch.note}”</p>
              )}
              <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', margin: 'var(--sp-2) 0 0' }}>
                Khoảng giá — chưa tính vào tổng cho đến khi Tasker xác nhận giá thật sau khi được duyệt.
              </p>
              <div className="flex gap-2" style={{ marginTop: 'var(--sp-3)' }}>
                {viewerRole === 'POSTER' ? (
                  <>
                    <Button icon="check" disabled={actionBusyBatchId === pendingBatch.id} onClick={() => onApprove(pendingBatch.id)}>
                      Đồng ý khoảng giá
                    </Button>
                    <Button variant="danger" icon="x" disabled={actionBusyBatchId === pendingBatch.id} onClick={() => onReject(pendingBatch.id)}>
                      Từ chối
                    </Button>
                  </>
                ) : (
                  <Button variant="secondary" icon="undo-2" disabled={actionBusyBatchId === pendingBatch.id} onClick={() => onWithdraw(pendingBatch.id)}>
                    Thu hồi
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {summary.approvedBatches.length > 0 && !hidePendingBatch && (
        <div style={{ marginTop: 'var(--sp-3)', paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="tc-label">Đang chờ xác nhận giá</span>
            <Badge tone="warning" icon="clock">{summary.approvedBatches.length} khoản</Badge>
          </div>
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', margin: 'var(--sp-2) 0 0' }}>
            Khoảng {formatVnd(summary.approvedBatches.reduce((s, b) => s + b.totalMinAmount, 0))} –{' '}
            {formatVnd(summary.approvedBatches.reduce((s, b) => s + b.totalMaxAmount, 0))}, <strong>chưa tính vào tổng</strong>{' '}
            cho đến khi Tasker xác nhận giá thật.
          </p>
          {viewerRole === 'TASKER' && onOpenConfirmPrice && onOpenWithdrawReason && (
            <div className="flex flex-col gap-2" style={{ marginTop: 'var(--sp-3)' }}>
              {summary.approvedBatches.map((batch) => (
                <div key={batch.id} className="flex items-center justify-between gap-2 flex-wrap">
                  <span style={{ fontSize: 'var(--fs-sm)' }}>Lần {batch.batchNo}</span>
                  <div className="flex gap-2">
                    <Button size="sm" icon="receipt" disabled={actionBusyBatchId === batch.id} onClick={() => onOpenConfirmPrice(batch.id)}>
                      Xác nhận giá
                    </Button>
                    <Button
                      variant="ghost" size="sm" icon="undo-2" style={{ borderColor: 'var(--amber-400)' }}
                      disabled={actionBusyBatchId === batch.id} onClick={() => onOpenWithdrawReason(batch.id)}
                    >
                      Huỷ
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

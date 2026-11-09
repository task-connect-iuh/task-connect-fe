import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Dialog } from '@ds/components/feedback/Dialog'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { KycStatus } from '@ds/components/marketplace/KycStatus'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { Select } from '@ds/components/forms/Select'
import { StatusPill } from '@ds/components/marketplace/StatusPill'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../components/AppShell.tsx'
import { ApiError } from '../api/client.ts'
import { findRefundObligation, listComplaintsAsTasker, requestRefundCheckoutLink } from '../api/complaint.ts'
import type { ComplaintSummary, RefundObligationSummary } from '../api/complaint.ts'
import { RefundObligationCard } from '../features/complaint/components/RefundObligationCard.tsx'
import { getPublicProfile } from '../api/users.ts'
import { bankNameByBin, COMMON_BANKS, getBankAccounts, linkBankAccount, retryWithdrawal } from '../api/payment.ts'
import type { BankAccountSummary } from '../api/payment.ts'
import { getMyEarnings } from '../api/tasks.ts'
import type { EarningLedgerEntry } from '../api/tasks.ts'
import { getMyLatestKyc, getMyLatestKycDetail } from '../api/users.ts'
import { formatVnd } from '../features/chat/chatFormat.ts'
import { useToastStore } from '../stores/useToastStore.ts'

interface OwedObligation {
  complaint: ComplaintSummary
  obligation: RefundObligationSummary
}

/**
 * Cac nghia vu hoan tien Tasker con phai tra (sau khieu nai AGREED/RESOLVED, trang thai
 * PENDING_PAYMENT/OVERDUE) - khong co endpoint "danh sach nghia vu hoan tien cua Tasker" rieng
 * (xem ComplaintController.java), nen goi listComplaintsAsTasker() roi tim tung
 * findRefundObligation(complaintId) - chap nhan N+1 vi so khieu nai cua 1 Tasker luon nho, cung
 * quyet dinh "khong them endpoint BE moi" da dung cho KhieuNaiDetailPage.tsx. Giu nguyen ca
 * ComplaintSummary (khong chi RefundObligationSummary) vi RefundObligationCard can status/
 * verdictReason/updatedAt cua complaint de dung dung khung "Admin phan xu" hay "Hai ben thong nhat".
 */
function useMyOwedRefundObligations() {
  const [owed, setOwed] = useState<OwedObligation[] | null>(null)

  useEffect(() => {
    listComplaintsAsTasker()
      .then((complaints) =>
        Promise.all(
          complaints.map((complaint) =>
            findRefundObligation(complaint.id)
              .then((obligation) => (obligation ? { complaint, obligation } : null))
              .catch(() => null),
          ),
        ),
      )
      .then((list) =>
        setOwed(
          list.filter((o): o is OwedObligation => o != null && (o.obligation.status === 'PENDING_PAYMENT' || o.obligation.status === 'OVERDUE')),
        ),
      )
      .catch(() => setOwed([]))
  }, [])

  return owed
}

/** Ten Poster (nguoi nhan hoan) cho tung khieu nai - cache theo posterId, N+1 chap nhan duoc vi it. */
function usePosterNames(owed: OwedObligation[] | null) {
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!owed) return
    owed.forEach(({ complaint }) => {
      if (names[complaint.posterId]) return
      getPublicProfile(complaint.posterId)
        .then((profile) => setNames((prev) => ({ ...prev, [complaint.posterId]: profile.fullName })))
        .catch(() => {})
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owed])

  return names
}

function RefundObligationBanner() {
  const navigate = useNavigate()
  const owed = useMyOwedRefundObligations()
  const posterNames = usePosterNames(owed)
  const [busyId, setBusyId] = useState<string | null>(null)

  if (!owed || owed.length === 0) return null

  const handlePay = (complaintId: string) => {
    setBusyId(complaintId)
    requestRefundCheckoutLink(complaintId)
      .then((ob) => { if (ob.checkoutUrl) window.location.href = ob.checkoutUrl })
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không tạo được link thanh toán.'))
      .finally(() => setBusyId(null))
  }

  return (
    <div className="flex flex-col gap-4">
      {owed.map(({ complaint, obligation }) => (
        <RefundObligationCard
          key={complaint.id}
          obligation={obligation}
          complaint={complaint}
          viewerIsPoster={false}
          taskerName="Bạn"
          posterName={posterNames[complaint.posterId] ?? 'người đăng việc'}
          refundBankLabel={null}
          busy={busyId === complaint.id}
          onPay={() => handlePay(complaint.id)}
          onViewDecision={() => navigate(`/khieu-nai/${complaint.id}`)}
        />
      ))}
    </div>
  )
}

const DOT = { ok: 'var(--teal-500)', money: 'var(--amber-400)', warn: 'var(--danger)', idle: 'var(--border)' }

function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

/** Nhan StatusPill/dong phu theo trang thai + retryCount - khop bang mapping trong design handoff. */
function statusLabel(row: EarningLedgerEntry): { pill: 'PENDING' | 'RELEASED' | 'FAILED'; label: string; sub: string } {
  if (row.status === 'COMPLETED') return { pill: 'RELEASED', label: 'Đã về tài khoản', sub: row.completedAt ? `Lúc ${formatClock(row.completedAt)}` : '' }
  if (row.status === 'PROCESSING') return { pill: 'PENDING', label: 'Đang chuyển', sub: 'Chờ ngân hàng' }
  if (row.status === 'PENDING' && row.retryCount > 0) {
    return { pill: 'PENDING', label: 'Đang tự thử lại', sub: row.nextRetryAt ? `Lần ${row.retryCount}/6 · tiếp lúc ${formatClock(row.nextRetryAt)}` : `Lần ${row.retryCount}/6` }
  }
  if (row.status === 'PENDING') return { pill: 'PENDING', label: 'Đang gửi lệnh', sub: '' }
  return { pill: 'FAILED', label: 'Chưa chuyển được', sub: 'Cần bạn thử lại' }
}

/**
 * Man "Thu nhap cua toi" (Checkpoint 10) - so thu nhap Tasker + quan ly tai khoan nhan tien. Theo
 * dung quy tac ngon ngu cua docs/PROGRESS-PAYMENT-MODULE.md: KHONG dung tu "vi"/"rut tien" tren
 * UI nay (de nghi quyet dinh nguoi dung ve nghi dinh vi dien tu) - khoan chua chuyen duoc goi la
 * "TaskConnect con no ban", endpoint backend van ten /wallet, /withdrawals nhu cu, chi doi o UI.
 */
export function ThuNhapPage() {
  const [withdrawals, setWithdrawals] = useState<EarningLedgerEntry[] | null>(null)
  const [banks, setBanks] = useState<BankAccountSummary[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState('ledger')
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [retryBusyId, setRetryBusyId] = useState<string | null>(null)

  const [kycState, setKycState] = useState<'loading' | 'missing' | 'verified' | 'other'>('loading')
  const [kycFullName, setKycFullName] = useState<string | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [fBin, setFBin] = useState(COMMON_BANKS[0].bin)
  const [fAcc, setFAcc] = useState('')
  const [fHolder, setFHolder] = useState('')
  const [accErr, setAccErr] = useState<string | null>(null)
  const [holderErr, setHolderErr] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)

  const refreshLedger = () => {
    getMyEarnings().then(setWithdrawals).catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được sổ thu nhập.'))
  }
  const refreshBanks = () => {
    getBankAccounts().then(setBanks).catch(() => setBanks([]))
  }

  useEffect(() => {
    refreshLedger()
    refreshBanks()
    getMyLatestKyc()
      .then((k) => {
        if (k.status !== 'VERIFIED') { setKycState('other'); return }
        setKycState('verified')
        getMyLatestKycDetail().then((d) => setKycFullName(d.fullNameOnId)).catch(() => {})
      })
      .catch((error) => setKycState(error instanceof ApiError && error.code === 'USR-404-KYC_NOT_FOUND' ? 'missing' : 'other'))
  }, [])

  // Poll moi 10s khi con dong PENDING/PROCESSING - tu cap nhat khi PaymentPayoutRetryJob chuyen
  // trang thai nen (xem docs/PROGRESS-PAYMENT-MODULE.md Checkpoint 9), khong can Tasker tai lai trang.
  useEffect(() => {
    const hasMoving = withdrawals?.some((r) => r.status === 'PENDING' || r.status === 'PROCESSING') ?? false
    if (!hasMoving) return
    const t = setInterval(refreshLedger, 10000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withdrawals])

  const handleRetry = (id: string) => {
    setRetryBusyId(id)
    // retryWithdrawal() (module Payment) tra ve WithdrawRequestSummary, khong co taskId/taskTitle
    // (cac truong do chi EarningLedgerEntry cua module Task moi co) - merge vao dong cu thay vi
    // thay the ca dong, de khong mat ten viec dang hien.
    retryWithdrawal(id)
      .then((updated) => setWithdrawals((prev) => prev?.map((r) => (r.id === id ? { ...r, ...updated } : r)) ?? null))
      .catch((error) => useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Thử chuyển lại thất bại.'))
      .finally(() => setRetryBusyId(null))
  }

  const handleSubmitLink = () => {
    let nextAccErr: string | null = null
    let nextHolderErr: string | null = null
    const acc = fAcc.replace(/\D/g, '')
    if (acc.length < 6) nextAccErr = 'Nhập số tài khoản, chỉ gồm chữ số.'
    if (!fHolder.trim()) nextHolderErr = 'Nhập tên chủ tài khoản.'
    setAccErr(nextAccErr)
    setHolderErr(nextHolderErr)
    if (nextAccErr || nextHolderErr) return

    setLinking(true)
    linkBankAccount(fBin, acc, fHolder.trim())
      .then(() => {
        setDialogOpen(false)
        setFAcc('')
        setFHolder('')
        setTab('bank')
        refreshBanks()
        useToastStore.getState().pushToast('success', 'Liên kết tài khoản ngân hàng thành công.')
      })
      .catch((error) => {
        if (error instanceof ApiError && error.code === 'PAY-400-BANK_ACCOUNT_NAME_MISMATCH') {
          setHolderErr('Tên chủ tài khoản không khớp với tên trên hồ sơ đã xác minh danh tính.')
        } else if (error instanceof ApiError && error.code === 'PAY-409-BANK_ACCOUNT_ALREADY_LINKED') {
          setAccErr('Tài khoản ngân hàng này đã được liên kết trước đó.')
        } else {
          useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Liên kết thất bại, thử lại sau.')
        }
      })
      .finally(() => setLinking(false))
  }

  const noBank = banks != null && banks.filter((b) => b.status === 'VERIFIED').length === 0
  const failed = withdrawals?.filter((r) => r.status === 'FAILED') ?? []
  const now = new Date()
  const monthRows = withdrawals?.filter((r) => { const d = new Date(r.createdAt); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() }) ?? []
  const sum = (pred: (r: EarningLedgerEntry) => boolean) => monthRows.filter(pred).reduce((a, r) => a + r.amount, 0)
  const primaryBank = banks?.find((b) => b.status === 'VERIFIED') ?? null

  return (
    <AppShell
      navValue="earnings"
      title="Thu nhập của tôi"
      subtitle="Tiền công tự chuyển về tài khoản ngân hàng của bạn ngay khi người đăng xác nhận hoàn tất. Bạn không cần bấm rút."
    >
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}
      <RefundObligationBanner />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-6)', alignItems: 'flex-start' }}>
        <div className="flex flex-col gap-4" style={{ flex: '1 1 560px', minWidth: 0 }}>
          {banks != null && noBank && (
            <Alert tone="warning" title="Chưa thể nhận việc">
              {kycState === 'missing' || kycState === 'other'
                ? 'Bạn cần hoàn tất xác minh danh tính (KYC), rồi liên kết một tài khoản ngân hàng đứng tên bạn. Khi chưa có, bạn chưa ứng tuyển hay nhận lời mời được.'
                : 'Bạn cần liên kết tài khoản ngân hàng đã xác minh trước khi ứng tuyển công việc hoặc nhận lời mời làm việc. Tiền công sẽ tự chuyển về tài khoản này.'}
            </Alert>
          )}
          {failed.length > 0 && (
            <Alert tone="warning" title={`${failed.length} khoản ${formatVnd(failed.reduce((a, r) => a + r.amount, 0))} chưa chuyển được`}>
              Hệ thống đã tự thử 6 lần nhưng ngân hàng chưa nhận. Tiền vẫn được TaskConnect ghi nợ cho bạn, không mất. Bấm "Thử chuyển lại" ở dòng tương ứng.
            </Alert>
          )}

          <Tabs
            tabs={[
              { value: 'ledger', label: 'Sổ thu nhập', count: withdrawals?.length ?? 0 },
              { value: 'bank', label: 'Tài khoản nhận tiền', count: banks?.length ?? 0 },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'ledger' && (
            withdrawals == null ? null : withdrawals.length === 0 ? (
              <EmptyState icon="hand-coins" title="Chưa có khoản thu nhập nào">
                Khi người đăng xác nhận hoàn tất một việc, tiền thực nhận (đã trừ phí nền tảng 8%) được ghi vào sổ này và chuyển ngay về tài khoản ngân hàng của bạn.
              </EmptyState>
            ) : (
              <Card padding="0">
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)', padding: 'var(--sp-3) var(--sp-5)', background: 'var(--brand-tint)', borderBottom: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-lg) var(--r-lg) 0 0' }}>
                  <span className="tc-label" style={{ width: 78, flex: 'none' }}>Ngày</span>
                  <span className="tc-label" style={{ flex: 1, minWidth: 0 }}>Công việc</span>
                  <span className="tc-label" style={{ width: 130, flex: 'none', textAlign: 'right' }}>Thực nhận</span>
                  <span className="tc-label" style={{ width: 150, flex: 'none' }}>Trạng thái chuyển</span>
                </div>
                {withdrawals.map((row) => {
                  const { pill, label, sub } = statusLabel(row)
                  const open = openRow === row.id
                  const bank = banks?.find((b) => b.id === row.bankAccountId)
                  return (
                    <div key={row.id} style={{ borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => setOpenRow(open ? null : row.id)}
                        style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--sp-4)', padding: 'var(--sp-4) var(--sp-5)', flexWrap: 'wrap' }}
                      >
                        <span className="tc-num" style={{ width: 78, flex: 'none', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{formatDay(row.createdAt)}</span>
                        <span style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--text-title)' }}>
                            {row.taskTitle ?? (row.bookingId ? `Khoản thu nhập #${row.bookingId.slice(0, 8)}` : 'Khoản thu nhập')}
                          </strong>
                        </span>
                        <span className="tc-num" style={{ width: 130, flex: 'none', textAlign: 'right', fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: 'var(--text-title)' }}>{formatVnd(row.amount)}</span>
                        <span style={{ width: 150, flex: 'none', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <StatusPill status={pill} label={label} size="sm" />
                          {sub && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{sub}</span>}
                        </span>
                      </button>
                      {open && (
                        <div style={{ padding: '0 var(--sp-5) var(--sp-5) calc(78px + var(--sp-4) + var(--sp-5))', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
                          {[
                            { text: `Người đăng xác nhận hoàn tất, ghi sổ ${formatVnd(row.amount)}`, time: formatDay(row.createdAt), dot: DOT.money },
                            { text: `Gửi lệnh chuyển về ${bank ? `${bankNameByBin(bank.bankBin)} ${bank.maskedAccountNumber}` : 'ngân hàng đã liên kết'}`, time: formatDay(row.createdAt), dot: DOT.ok },
                            ...(row.status === 'COMPLETED' ? [{ text: 'Ngân hàng đã nhận tiền', time: row.completedAt ? formatClock(row.completedAt) : '', dot: DOT.ok }] : []),
                            ...(row.status === 'PROCESSING' ? [{ text: 'Cổng thanh toán đã nhận lệnh, đang chờ ngân hàng xác nhận', time: 'Thường xong trong vài phút', dot: DOT.idle }] : []),
                            ...(row.status === 'PENDING' && row.retryCount > 0 ? [{ text: `Lần ${row.retryCount}/6 chưa thành công, tự thử lại lúc ${row.nextRetryAt ? formatClock(row.nextRetryAt) : '—'}`, time: 'Bạn không cần làm gì', dot: DOT.warn }] : []),
                            ...(row.status === 'FAILED' ? [{ text: 'Cả 6 lần đều chưa thành công, chuyển sang "Còn nợ"', time: row.completedAt ? formatClock(row.completedAt) : '', dot: DOT.warn }] : []),
                          ].map((st, i) => (
                            <div key={i} className="flex gap-3 items-start">
                              <span style={{ width: 8, height: 8, marginTop: 7, flex: 'none', borderRadius: 'var(--r-pill)', background: st.dot }} />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-title)', fontWeight: 'var(--fw-semibold)' }}>{st.text}</div>
                                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{st.time}</div>
                              </div>
                            </div>
                          ))}
                          {row.failureReason && row.status === 'FAILED' && (
                            <p style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-body)', padding: 'var(--sp-3) var(--sp-4)', background: 'var(--paper-1)', borderRadius: 'var(--r-md)' }}>
                              Lý do từ ngân hàng: {row.failureReason}
                            </p>
                          )}
                          {row.status === 'FAILED' && (
                            <div className="flex gap-3 items-center flex-wrap">
                              <Button icon="refresh-cw" disabled={retryBusyId === row.id} onClick={() => handleRetry(row.id)}>Thử chuyển lại</Button>
                              <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                                Chuyển lại đúng {formatVnd(row.amount)} về {bank ? `${bankNameByBin(bank.bankBin)} ${bank.maskedAccountNumber}` : 'ngân hàng đã liên kết'}.
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </Card>
            )
          )}

          {tab === 'bank' && (
            <div className="flex flex-col gap-3">
              {banks != null && banks.length === 0 && (
                <EmptyState icon="landmark" title="Chưa có tài khoản nhận tiền" action={<Button icon="link" onClick={() => setDialogOpen(true)}>Liên kết ngân hàng</Button>}>
                  Tên chủ tài khoản phải trùng với tên trên hồ sơ đã xác minh danh tính. Hệ thống kiểm tra ngay khi bạn bấm liên kết.
                </EmptyState>
              )}
              {banks?.map((b, i) => (
                <Card key={b.id} padding="var(--sp-4) var(--sp-5)">
                  <div className="flex items-center gap-4 flex-wrap">
                    <div style={{ width: 40, height: 40, flex: 'none', borderRadius: 'var(--r-pill)', background: 'var(--brand-tint)', color: 'var(--teal-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="landmark" size={18} />
                    </div>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--text-title)' }}>{bankNameByBin(b.bankBin)}</strong>
                      <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', marginTop: 2 }}>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{b.maskedAccountNumber}</span> · {b.accountHolderName}
                      </div>
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>Liên kết {formatDay(b.createdAt)}</div>
                    </div>
                    {b.status === 'VERIFIED' && i === (banks?.findIndex((x) => x.status === 'VERIFIED') ?? -1) && (
                      <Badge tone="brand" icon="arrow-down-to-line">Nhận tiền công mới</Badge>
                    )}
                    {b.status === 'VERIFIED' && <Badge tone="neutral" icon="badge-check">Đã xác minh</Badge>}
                  </div>
                </Card>
              ))}
              {banks != null && banks.length > 0 && (
                <p style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-muted)' }}>
                  Tiền công mới luôn chuyển về tài khoản đã xác minh liên kết gần nhất. Khoản đã ghi sổ trước đó vẫn chuyển về tài khoản cũ khi thử lại. Số tài khoản chỉ hiện 4 số cuối.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5" style={{ flex: '0 1 380px', minWidth: 280, position: 'sticky', top: 'var(--sp-5)' }}>
          <Card tone="money" padding="var(--sp-5)">
            <div className="flex flex-col gap-3">
              <MoneyAmount value={sum(() => true)} size="lg" tone="money" label={`Thu nhập tháng ${now.getMonth() + 1}`} />
              <div>
                <DataRow label="Đã về tài khoản" value={formatVnd(sum((r) => r.status === 'COMPLETED'))} numeric />
                <DataRow label="Đang chuyển" value={formatVnd(sum((r) => r.status === 'PROCESSING' || r.status === 'PENDING'))} numeric />
                <DataRow label="TaskConnect còn nợ bạn" value={formatVnd(sum((r) => r.status === 'FAILED'))} numeric strong style={{ borderBottom: 'none' }} />
              </div>
              <p style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-body)' }}>
                "Còn nợ" là các khoản đã tự thử 6 lần mà ngân hàng chưa nhận. Thu nhập đã trừ phí nền tảng 8%.
              </p>
            </div>
          </Card>

          <Card padding="var(--sp-5)">
            <div className="flex flex-col gap-3">
              <div className="tc-label">Tài khoản nhận tiền</div>
              {primaryBank ? (
                <div>
                  <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--text-title)' }}>{bankNameByBin(primaryBank.bankBin)} {primaryBank.maskedAccountNumber}</strong>
                  <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 2 }}>{primaryBank.accountHolderName}</div>
                </div>
              ) : (
                <p style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-body)' }}>Chưa có. Bạn cần một tài khoản đã xác minh trước khi ứng tuyển hoặc nhận lời mời.</p>
              )}
              <Button variant={primaryBank ? 'secondary' : 'primary'} icon="landmark" block onClick={() => { setDialogOpen(true); setFAcc(''); setFHolder(''); setAccErr(null); setHolderErr(null) }}>
                {primaryBank ? 'Đổi tài khoản nhận tiền' : 'Liên kết ngân hàng'}
              </Button>
            </div>
          </Card>

          <Alert tone="info" title="Chuyển lỗi thì hệ thống tự thử lại">
            Nếu ngân hàng chưa nhận, TaskConnect tự thử lại sau 1, 5, 15, 30 và 60 phút. Bạn chỉ cần thao tác khi cả 6 lần đều không thành công.
          </Alert>
        </div>
      </div>

      {dialogOpen && (
        <Dialog
          open={dialogOpen}
          title="Liên kết tài khoản nhận tiền"
          subtitle="Tiền công sẽ tự chuyển về tài khoản này"
          onClose={() => setDialogOpen(false)}
          footer={(
            <div className="flex gap-3 justify-end flex-wrap">
              <Button variant="secondary" onClick={() => setDialogOpen(false)}>Để sau</Button>
              {kycState === 'verified' && (
                <Button icon="link" disabled={linking} onClick={handleSubmitLink}>Liên kết</Button>
              )}
            </div>
          )}
        >
          <div className="flex flex-col gap-4">
            {kycState !== 'verified' && (
              <KycStatus state="unverified" reason="Bạn cần hoàn tất xác minh danh tính (KYC) trước khi liên kết tài khoản ngân hàng." />
            )}
            <Field label="Ngân hàng" required>
              <Select options={COMMON_BANKS.map((b) => ({ value: b.bin, label: b.name }))} value={fBin} onChange={(e) => setFBin(e.target.value)} disabled={kycState !== 'verified'} />
            </Field>
            <Field label="Số tài khoản" required error={accErr ?? undefined}>
              <Input icon="hash" placeholder="Ví dụ 0071000123456" value={fAcc} onChange={(e) => { setFAcc(e.target.value); setAccErr(null) }} disabled={kycState !== 'verified'} />
            </Field>
            <Field
              label="Tên chủ tài khoản"
              required
              error={holderErr ?? undefined}
              hint={kycFullName ? `Phải trùng với tên trên hồ sơ đã xác minh: ${kycFullName}. Không phân biệt hoa thường hay dấu.` : undefined}
            >
              <Input icon="user-round" placeholder="NGUYEN VAN AN" value={fHolder} onChange={(e) => { setFHolder(e.target.value); setHolderErr(null) }} disabled={kycState !== 'verified'} />
            </Field>
          </div>
        </Dialog>
      )}
    </AppShell>
  )
}

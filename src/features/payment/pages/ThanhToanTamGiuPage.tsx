import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Icon } from '@ds/components/core/Icon'
import { AppShell } from '../../../components/AppShell.tsx'
import { ApiError } from '../../../api/client.ts'
import { getExtraCostSummary, getTask, getTaskApplicants, requestEscrowCheckoutLink } from '../../../api/tasks.ts'
import type { ExtraCostMoneySummaryResponse, TaskApplicationResponse, TaskResponse } from '../../../api/tasks.ts'
import { getSystemParameters } from '../../../api/systemParameters.ts'
import { formatVnd } from '../../../features/chat/chatFormat.ts'

/**
 * Man "Thanh toan tam giu" (Checkpoint 10, bu khoang trong FE sau khi tich hop PayOS that) -
 * Poster thanh toan qua PayOS ngay sau khi chon Tasker (booking dang PENDING_ESCROW), hoac nap
 * them khi vua duyet 1 dot chi phi phat sinh (cung man, phan biet bang query ?topup=1 do noi goi
 * dieu huong sang - xem TaskCandidatesPage.tsx/PostAssignmentFlow.tsx).
 *
 * Sua lai 2026-11-14 (bao cao nguoi dung): ghi chu cu o day noi "KHONG co nhanh REFUNDED, backend
 * chua co luong Poster huy booking CONFIRMED" - DA SAI, BookingFacadeImpl.cancelByPoster() ton tai
 * va dua hold ve REFUNDED. Hau qua cu la isFailed chi xet bookingStatus === 'CANCELLED' nen MOI
 * booking bi huy deu hien "Ban chua bi tru tien", ke ca booking Poster da tra tien that va dang
 * duoc hoan ve - noi sai ve tien. Nay tach 2 nhanh bang escrowStatus (FAILED vs REFUNDED).
 *
 * Them cung ngay (V2): trang thai "da het han nhung he thong chua ket luan" (isSettling) - dong ho
 * FE ve 00:00 truoc khi PaymentEscrowExpiryJob kip quet va doi soat voi PayOS, khoang trong tu 0
 * den ~15s. Trong khoang do FE KHONG duoc tu ket luan FAILED (tien co the da toi, job se cuu thanh
 * HELD) nhung phai chan nut thanh toan lai, khong de Poster chuyen khoan vao mot link da chet.
 */
export function ThanhToanTamGiuPage() {
  const { taskId, applicationId } = useParams<{ taskId: string; applicationId: string }>()
  const navigate = useNavigate()
  const isTopup = new URLSearchParams(window.location.search).get('topup') === '1'

  const [task, setTask] = useState<TaskResponse | null>(null)
  const [application, setApplication] = useState<TaskApplicationResponse | null>(null)
  const [summary, setSummary] = useState<ExtraCostMoneySummaryResponse | null>(null)
  // checkoutUrl cua LAN GIU TIEN DAU TIEN (khac phien topup) phai xin rieng qua
  // requestEscrowCheckoutLink() - ExtraCostMoneySummaryResponse.checkoutUrl CHI danh cho phien
  // "Nap" chi phi phat sinh, confirmApplication() chi tra link nay dung 1 LAN duy nhat luc vua
  // chon Tasker xong nen tai lai trang se mat, phai xin lai (xem Javadoc backend
  // TaskApplicationService.requestEscrowCheckoutLink()).
  const [initialCheckoutUrl, setInitialCheckoutUrl] = useState<string | null>(null)
  const [timeoutMinutes, setTimeoutMinutes] = useState<number | null>(null)
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const refresh = () => {
    if (!taskId || !applicationId) return Promise.resolve()
    return Promise.all([
      getTask(taskId),
      getTaskApplicants(taskId),
      getExtraCostSummary(applicationId),
      isTopup ? Promise.resolve(null) : requestEscrowCheckoutLink(taskId, applicationId).catch(() => null),
    ]).then(([t, candidates, s, b]) => {
      setTask(t)
      setApplication(candidates.find((c) => c.id === applicationId) ?? null)
      setSummary(s)
      if (b) setInitialCheckoutUrl(b.checkoutUrl)
    })
  }

  useEffect(() => {
    refresh().catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được dữ liệu thanh toán.'))
    getSystemParameters().then((p) => {
      setTimeoutMinutes(p.escrowPaymentTimeoutMinutes)
      setPlatformFeeRate(p.platformFeeRate)
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, applicationId])

  const bookingStatus = application?.bookingStatus ?? null
  // Nhanh topup KHONG dung bookingStatus de xet pending/held - booking da CONFIRMED tu truoc do
  // roi (Poster da giao viec xong), chi co phien "Nap" (PaymentEscrowTopup) la dang cho thanh
  // toan rieng. Phai xet qua summary.deltaNeeded (con thieu bao nhieu de dat requiredTotal) -
  // dung bookingStatus se luon roi vao nhanh "da giu" (isHeld) du nguoi dung chua nap gi ca.
  const isPending = isTopup ? (summary ? summary.deltaNeeded > 0 : true) : bookingStatus === 'PENDING_ESCROW'
  // 2 loai booking CANCELLED, PHAI phan biet bang escrowStatus chu khong phai bookingStatus mot
  // minh (xem Javadoc class): REFUNDED = Poster da tra tien that roi moi huy lich hen, tien dang
  // duoc hoan ve; con lai (FAILED, hoac null voi booking cu/FEE_ONLY_ESCROW khong co hold) = het
  // han chuyen khoan, chua bao gio co tien vao he thong.
  const escrowStatus = application?.escrowStatus ?? null
  const isRefunded = !isTopup && bookingStatus === 'CANCELLED' && escrowStatus === 'REFUNDED'
  const isFailed = !isTopup && bookingStatus === 'CANCELLED' && !isRefunded
  const isHeld = isTopup
    ? summary != null && summary.deltaNeeded <= 0
    : bookingStatus != null && !isPending && !isFailed && !isRefunded

  // Poll moi 5s khi con PENDING, de tu chuyen sang HELD/CANCELLED ngay khi PayOS bao ket qua
  // (webhook) hoac PaymentEscrowExpiryJob het han - khong can Poster tu bam lai moi lan. Them
  // isRefunded chua co refundCompletedAt (2026-11-26) - EscrowRefundPayoutJob doi chieu PayOS
  // mien quet moi phut, poll de FE tu chuyen "dang hoan ve" -> "da hoan ve" khong can tai lai trang.
  const isAwaitingRefundConfirmation = isRefunded && !application?.refundCompletedAt
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    if (!isPending && !isAwaitingRefundConfirmation) {
      if (pollRef.current) clearInterval(pollRef.current)
      return
    }
    pollRef.current = setInterval(() => { refresh().catch(() => {}) }, 5000)
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPending, isAwaitingRefundConfirmation])

  // Han thanh toan - doc THANG tu application.escrowExpiresAt (lan giu tien dau) hoac
  // summary.checkoutExpiresAt (phien "Nap" topup, bao cao nguoi dung - truoc day nhanh topup
  // KHONG hien dem nguoc nao ca du BE da co han 15 phut cung tham so voi lan giu tien dau). Chi
  // dung de hien thi, khong dung de tu quyet dinh FAILED - trang thai that luon lay tu
  // bookingStatus/summary qua polling o tren.
  const deadline = useMemo(() => {
    const iso = isTopup ? summary?.checkoutExpiresAt : application?.escrowExpiresAt
    if (!iso) return null
    return new Date(iso).getTime()
  }, [isTopup, summary?.checkoutExpiresAt, application?.escrowExpiresAt])

  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!isPending || !deadline) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [isPending, deadline])

  // QUAN TRONG: deltaNeeded CHI dung dung cho topup - holdInitial() (phia BE) ghi heldAmount =
  // dung muc tieu ngay tu luc tao ban ghi PENDING (chua thu that), nen deltaNeeded = requiredTotal
  // - heldAmount LUON ra 0 cho lan giu tien dau tien du chua ai tra dong nao (xem Javadoc
  // PaymentFacadeImpl.holdInitial()/toWithdrawSummary trong docs/PROGRESS-PAYMENT-MODULE.md).
  // topUpToTarget() thi khac - hold.heldAmount GIU NGUYEN gia tri da giu that truoc do cho den
  // khi webhook xac nhan, nen deltaNeeded cho topup moi dung la "con thieu bao nhieu".
  const due = summary ? (isTopup ? summary.deltaNeeded : summary.requiredTotal) : 0
  const checkoutUrl = isTopup ? (summary?.checkoutUrl ?? null) : initialCheckoutUrl
  const taskerName = application?.taskerName ?? 'Tasker'

  const pad = (n: number) => String(n).padStart(2, '0')
  const left = deadline ? Math.max(0, deadline - now) : null
  const urgent = left != null && left < 3 * 60000
  const timerText = left != null ? `${pad(Math.floor(left / 60000))}:${pad(Math.floor((left % 60000) / 1000))}` : '--:--'
  // Dong ho da ve 00:00 nhung BE chua ket luan - PaymentEscrowExpiryJob quet moi 15s va con phai
  // goi PayOS doi soat (GET /v2/payment-requests/{orderCode}) truoc khi dam huy, nen bookingStatus
  // van la PENDING_ESCROW them mot luc. FE KHONG duoc tu ket luan FAILED o day (tien co the da toi
  // dung han, job se cuu hold thanh HELD) - chi chan nut thanh toan de Poster khong chuyen khoan
  // vao mot link PayOS da qua expiredAt, va noi ro he thong dang doi soat.
  const isSettling = isPending && left === 0

  return (
    <AppShell
      navValue="jobs"
      title={isTopup ? 'Nạp thêm tiền lưu trên hệ thống' : 'Thanh toán qua hệ thống'}
      subtitle={task ? `${task.title} · ${taskerName}` : undefined}
      actions={<Button variant="secondary" icon="arrow-left" onClick={() => navigate(`/viec-cua-toi/${taskId}`)}>Về việc này</Button>}
    >
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-6)', alignItems: 'flex-start' }}>
        <div className="flex flex-col gap-5" style={{ flex: '1 1 520px', minWidth: 0 }}>
          {isPending && summary && (
            <Card padding="var(--sp-6)">
              <div className="flex flex-col gap-5">
                <div className="flex items-start gap-5 flex-wrap">
                  <div className="flex flex-col gap-2" style={{ flex: 1, minWidth: 240 }}>
                    <span className="tc-label">{isTopup ? 'Cần nạp thêm' : 'Cần thanh toán'}</span>
                    <span className="tc-num" style={{ fontSize: 44, lineHeight: 1.1, fontWeight: 'var(--fw-black)', color: 'var(--text-title)' }}>
                      {formatVnd(due)}
                    </span>
                    <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                      {isTopup
                        ? 'Bạn vừa duyệt chi phí phát sinh nên số tiền lưu trên hệ thống cần tăng thêm. Thanh toán phần chênh lệch để Tasker tiếp tục làm.'
                        : `Việc đang được giữ chỗ cho ${taskerName}. Thanh toán trong thời hạn để xác nhận giao việc; quá hạn, lượt giao việc tự huỷ.`}
                    </p>
                  </div>
                  {deadline && (
                    <div
                      className="flex flex-col"
                      style={{
                        flex: 'none', minWidth: 150, border: `var(--bw) solid ${urgent ? 'var(--danger)' : 'var(--border)'}`,
                        background: urgent ? 'var(--danger-tint)' : 'var(--surface-card)', borderRadius: 'var(--r-md)',
                        padding: 'var(--sp-3) var(--sp-4)', gap: 2,
                      }}
                    >
                      <span className="tc-label" style={{ color: urgent ? 'var(--danger)' : 'var(--text-title)' }}>{isSettling ? 'Đã hết hạn' : 'Còn lại'}</span>
                      <span className="tc-num" style={{ fontSize: 32, fontWeight: 'var(--fw-black)', color: urgent ? 'var(--danger)' : 'var(--text-title)' }}>{timerText}</span>
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                        {isSettling ? 'Đang đối soát' : `Thời hạn ${timeoutMinutes ?? '…'} phút`}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex gap-3 flex-wrap">
                  <Button
                    variant="money"
                    size="lg"
                    icon="external-link"
                    disabled={!checkoutUrl || isSettling}
                    onClick={() => checkoutUrl && !isSettling && window.open(checkoutUrl, '_blank')}
                  >
                    Thanh toán qua PayOS
                  </Button>
                </div>
                {/* isSettling che canh bao "chua tao duoc link" - het han roi thi link con hay
                    khong khong con y nghia gi, va 2 Alert chong nhau chi lam nguoi dung roi. */}
                {isSettling ? (
                  <Alert tone="warning" title="Đã hết thời hạn, hệ thống đang đối soát">
                    Vui lòng không chuyển khoản thêm. Hệ thống đang kiểm tra với PayOS xem tiền có tới
                    trước thời hạn hay không, việc này mất vài giây. Nếu tiền tới sau thời hạn, khoản
                    đó sẽ được hoàn về tài khoản bạn đã chuyển.
                  </Alert>
                ) : !checkoutUrl && (
                  <Alert tone="warning" title="Chưa tạo được link thanh toán">
                    Cổng PayOS không phản hồi lúc tạo link. Việc vẫn giữ chỗ đến hết thời hạn; tải lại trang để thử lấy link mới.
                  </Alert>
                )}
                {urgent && !isSettling && (
                  <Alert tone="danger" title="Sắp hết thời hạn">
                    Còn dưới 3 phút. Chuyển khoản sau thời hạn sẽ không giữ được lượt giao việc này -
                    khoản tiền đó sẽ được hoàn về tài khoản bạn đã chuyển, không bị trừ phí.
                  </Alert>
                )}
                <div className="flex flex-col gap-3" style={{ paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) dashed var(--border-subtle)' }}>
                  {[
                    'Bấm "Thanh toán qua PayOS", trang PayOS mở trong tab mới với mã QR và thông tin chuyển khoản.',
                    'Quét QR bằng app ngân hàng. Giữ nguyên số tiền và nội dung chuyển khoản.',
                    'Quay lại đây. Trạng thái chuyển sang "Đã lưu trên hệ thống" ngay khi PayOS xác nhận.',
                  ].map((text, i) => (
                    <div key={i} className="flex gap-3 items-start">
                      <span
                        className="tc-num"
                        style={{
                          width: 26, height: 26, flex: 'none', borderRadius: 'var(--r-pill)', border: 'var(--bw) solid var(--border)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)',
                        }}
                      >{i + 1}</span>
                      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-body)' }}>{text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {isHeld && (
            <Card padding="var(--sp-6)">
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <div style={{ width: 44, height: 44, flex: 'none', borderRadius: 'var(--r-pill)', background: 'var(--brand-tint)', color: 'var(--teal-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="shield-check" size={22} />
                  </div>
                  <h2 style={{ fontSize: 'var(--fs-h3)' }}>Đã giao việc cho {taskerName}</h2>
                </div>
                <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                  TaskConnect đang giữ {formatVnd(summary?.heldAmount ?? 0)}. Tiền chỉ được chuyển cho tasker khi bạn bấm "Xác nhận hoàn tất".
                </p>
                <div className="flex gap-3 flex-wrap">
                  <Button variant="secondary" icon="clipboard-list" onClick={() => navigate(`/viec-cua-toi/${taskId}`)}>Về việc này</Button>
                </div>
              </div>
            </Card>
          )}

          {isFailed && (
            <Card padding="var(--sp-6)">
              <div className="flex flex-col gap-4">
                <Alert tone="danger" title="Đã quá thời hạn, lượt giao việc bị huỷ">
                  Hệ thống không nhận được thanh toán đúng hạn, nên lượt giao việc cho {taskerName} đã tự huỷ. Bạn chưa bị trừ tiền.
                </Alert>
                {/* Cau "chon lai Tasker nay" la DUNG tu V113 (uq_booking_bookings_alive_application
                    thay cho UNIQUE(application_id)) - truoc do bam "Chon nguoi nay" lai chinh ung
                    vien do se vi pham UNIQUE va bao loi, FE dang hua mot viec khong lam duoc. */}
                <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
                  Việc vẫn đang mở để nhận ứng tuyển. Bạn có thể chọn lại Tasker này nếu họ vẫn rảnh, hoặc chọn người khác.
                </p>
                <div className="flex gap-3 flex-wrap">
                  <Button icon="users" onClick={() => navigate(`/viec-cua-toi/${taskId}/ung-vien`)}>Xem lại ứng viên</Button>
                  <Button variant="secondary" icon="clipboard-list" onClick={() => navigate('/viec-cua-toi')}>Về Việc của tôi</Button>
                </div>
              </div>
            </Card>
          )}

          {/* Nhanh REFUNDED - Poster DA tra tien that roi moi huy lich hen (cancelByPoster()), khac
              han nhanh isFailed o tren ve mat tien. Tuyet doi khong dung chung copy "Ban chua bi tru
              tien": tien da ra khoi tai khoan nguoi dung va dang tren duong hoan ve. Tach 2 trang
              thai bang refundCompletedAt (them 2026-11-26, vang loi vo thoi han da phat hien) -
              truoc day luon hien "dang hoan ve" vinh vien du PayOS da chi tien xong hay chua. */}
          {isRefunded && (
            <Card padding="var(--sp-6)">
              <div className="flex flex-col gap-4">
                {application?.refundCompletedAt ? (
                  <Alert tone="success" title="Lịch hẹn đã huỷ, tiền đã hoàn về">
                    Lượt giao việc cho {taskerName} đã huỷ. Khoản tạm giữ đã được hoàn về tài khoản bạn
                    đã chuyển, không bị trừ phí nền tảng.
                  </Alert>
                ) : (
                  <Alert tone="warning" title="Lịch hẹn đã huỷ, tiền đang được hoàn về">
                    Lượt giao việc cho {taskerName} đã huỷ. Khoản tạm giữ đang được hoàn về tài khoản bạn
                    đã chuyển, không bị trừ phí nền tảng. Thời gian về tới tài khoản tuỳ ngân hàng.
                  </Alert>
                )}
                <div className="flex gap-3 flex-wrap">
                  <Button icon="users" onClick={() => navigate(`/viec-cua-toi/${taskId}/ung-vien`)}>Xem lại ứng viên</Button>
                  <Button variant="secondary" icon="clipboard-list" onClick={() => navigate('/viec-cua-toi')}>Về Việc của tôi</Button>
                </div>
              </div>
            </Card>
          )}

          {task && application && (
            <Card padding="var(--sp-4) var(--sp-5)">
              <div className="flex items-center gap-4 flex-wrap">
                <Avatar name={taskerName} size={44} />
                <div style={{ flex: 1, minWidth: 180 }}>
                  <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--text-title)' }}>{taskerName}</strong>
                  <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 2 }}>{task.title}</div>
                </div>
                <Badge tone={summary?.paymentMethod === 'FULL_ESCROW' ? 'brand' : 'neutral'} icon={summary?.paymentMethod === 'FULL_ESCROW' ? 'shield-check' : 'percent'}>
                  {summary?.paymentMethod === 'FULL_ESCROW' ? 'Giữ 100% giá chốt' : 'Chỉ giữ phí 8%'}
                </Badge>
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-5" style={{ flex: '0 1 380px', minWidth: 280, position: 'sticky', top: 'var(--sp-5)' }}>
          {summary && (
            <Card tone="money" padding="var(--sp-5)">
              <div className="tc-label" style={{ marginBottom: 'var(--sp-2)', color: 'var(--amber-700)' }}>
                {isTopup ? 'Chênh lệch cần nạp' : 'Chi tiết thanh toán'}
              </div>
              <DataRow label="Giá gốc" value={formatVnd(summary.requiredTotal)} numeric />
              {platformFeeRate != null && (
                <DataRow
                  label={`Phí nền tảng (${Math.round(platformFeeRate * 100)}%)`}
                  value={formatVnd(Math.floor(summary.requiredTotal * platformFeeRate))}
                  numeric
                />
              )}
              {/* Chi hien o phien "Nap" - day la so da thanh toan that tu lan truoc, can de giai
                  thich vi sao "Tong thanh toan" (chenh lech) thap hon "Gia goc". O lan giu tien dau
                  tien so nay luon la 0 nen bo di cho dung voi yeu cau "chi 3 dong". */}
              {isTopup && summary.heldAmount > 0 && (
                <DataRow label="Đã lưu trên hệ thống" value={formatVnd(summary.heldAmount)} numeric />
              )}
              <DataRow label="Tổng thanh toán" value={formatVnd(due)} numeric strong style={{ borderBottom: 'none' }} />
              <p style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.6, color: 'var(--text-body)', marginTop: 'var(--sp-3)' }}>
                {summary.paymentMethod === 'FULL_ESCROW'
                  ? 'Khi bạn xác nhận hoàn tất, Tasker nhận phần còn lại sau phí nền tảng.'
                  : 'Bạn tự trả phần còn lại cho Tasker ngoài hệ thống; TaskConnect không quản lý khoản đó.'}
              </p>
            </Card>
          )}
          <Alert tone="info" title="Tiền được giữ an toàn">
            TaskConnect giữ tiền đến khi bạn bấm "Xác nhận hoàn tất". Huỷ trước lúc Tasker bắt đầu di chuyển được hoàn 100%.
          </Alert>
        </div>
      </div>
    </AppShell>
  )
}

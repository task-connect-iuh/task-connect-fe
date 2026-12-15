import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { AppShell } from '../../../components/AppShell.tsx'
import { ApiError } from '../../../api/client.ts'
import { resolveBookingRedirect } from '../../../api/tasks.ts'

export type PaymentReturnVariant =
  | 'return' | 'cancel' | 'topup-return' | 'topup-cancel' | 'platform-fee-return' | 'platform-fee-cancel'

/**
 * Landing page PayOS dieu huong ve SAU KHI Poster thanh toan/huy tren trang PayOS (Checkpoint 10,
 * bu khoang trong lon - PaymentFacadeImpl.holdInitial()/topUpToTarget() cau hinh 4 returnUrl/
 * cancelUrl (/payment/return, /payment/cancel, /payment/topup-return, /payment/topup-cancel) tro
 * ve FE tu truoc, nhung CHUA TUNG co route/component nao khop, nen PayOS dieu huong ve se ra 404
 * that su (nguoi dung bao cao truc tiep). PayOS chi gui kem duoc {@code bookingId} trong query
 * string (khong biet gi ve taskId/applicationId cua TaskConnect) - trang nay tra nguoc qua
 * resolveBookingRedirect() roi dieu huong tiep ve dung ThanhToanTamGiuPage.tsx (?topup=1 cho 2
 * variant topup). Trang thai THAT SU van lay tu webhook PayOS (da xu ly o backend truoc khi
 * trinh duyet kip chay toi day) - trang nay thuan tuy dieu huong/UX, KHONG tu doi trang thai gi.
 *
 * <p>Addendum (sua bug 2026-10-16) - them 2 variant platform-fee-return/-cancel, cung 404 y het
 * (PaymentFacadeImpl.requestPlatformFeeCheckoutLink() da cau hinh 2 URL nay tu truoc nhung chua
 * tung co route khop). Khac 4 variant con lai o 2 diem: (1) nguoi thanh toan la TASKER chu khong
 * phai Poster (resolveBookingRedirect() da mo rong o backend de chap nhan ca taskerId), (2) dieu
 * huong tiep ve /tim-viec/:taskId (TaskerJobDetailPage.tsx, PostAssignmentFlow nhanh phi nen
 * tang) thay vi ThanhToanTamGiuPage.tsx - trang do la cua Poster, Tasker khong co quyen vao.
 */
export function PaymentReturnPage({ variant }: { variant: PaymentReturnVariant }) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const isCancel = variant === 'cancel' || variant === 'topup-cancel' || variant === 'platform-fee-cancel'
  const isTopup = variant === 'topup-return' || variant === 'topup-cancel'
  const isPlatformFee = variant === 'platform-fee-return' || variant === 'platform-fee-cancel'

  useEffect(() => {
    const bookingId = new URLSearchParams(window.location.search).get('bookingId')
    if (!bookingId) {
      setError('Thiếu thông tin việc cần thanh toán trong đường dẫn.')
      return
    }
    resolveBookingRedirect(bookingId)
      .then(({ taskId, applicationId }) => {
        navigate(
          isPlatformFee
            ? `/tim-viec/${taskId}`
            : `/viec-cua-toi/${taskId}/thanh-toan/${applicationId}${isTopup ? '?topup=1' : ''}`,
          { replace: true },
        )
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Không tìm thấy việc tương ứng.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <AppShell navValue="jobs" title={isCancel ? 'Đã huỷ thanh toán' : 'Đang xác nhận thanh toán'}>
      <Card padding="var(--sp-6)" style={{ maxWidth: 520, margin: '0 auto' }}>
        <div className="flex flex-col gap-4" style={{ alignItems: 'center', textAlign: 'center' }}>
          <Icon name={isCancel ? 'circle-x' : 'loader-circle'} size={32} />
          {error ? (
            <>
              <Alert tone="danger" title="Không chuyển trang tự động được">{error}</Alert>
              <Button icon="clipboard-list" onClick={() => navigate('/viec-cua-toi')}>Về Việc của tôi</Button>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 'var(--fs-body)', color: 'var(--text-body)', lineHeight: 1.6 }}>
              {isCancel
                ? 'Bạn vừa huỷ thanh toán trên PayOS. Đang quay lại trang việc để xem lại trạng thái.'
                : 'PayOS đã ghi nhận. Đang chuyển về trang việc để xem trạng thái mới nhất.'}
            </p>
          )}
        </div>
      </Card>
    </AppShell>
  )
}

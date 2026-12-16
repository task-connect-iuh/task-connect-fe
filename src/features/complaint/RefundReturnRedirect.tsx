import { Navigate, useParams } from 'react-router-dom'

/**
 * ComplaintFacadeImpl.requestRefundCheckoutLink() cau hinh returnUrl/cancelUrl PayOS tro ve
 * /complaints/:complaintId/refund-return|refund-cancel (tien to tieng Anh) nhung FE chi dang ky
 * route tieng Viet /khieu-nai/:complaintId, nen PayOS dieu huong ve se 404 - giong bug da gap voi
 * /payment/return (xem PaymentReturnPage.tsx). Trang thai THAT SU van lay tu webhook PayOS, trang
 * nay chi dieu huong UX ve dung thread khieu nai.
 */
export function RefundReturnRedirect() {
  const { complaintId } = useParams<{ complaintId: string }>()
  return <Navigate to={complaintId ? `/khieu-nai/${complaintId}` : '/khieu-nai'} replace />
}

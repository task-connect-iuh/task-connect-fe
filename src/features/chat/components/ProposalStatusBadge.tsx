import { Badge } from '@ds/components/core/Badge'
import type { ProposalStatus } from '../../../api/chat.ts'

interface ProposalStatusBadgeProps {
  status: ProposalStatus
  /** Nguoi dang xem co phai la nguoi tao de xuat nay khong. */
  mine: boolean
  /** Hoi thoai da dong - de xuat con PROPOSED khong con ai xu ly duoc nua nen khong hien "Cho ban quyet dinh". */
  closed?: boolean
}

/**
 * Nhan trang thai dung chung cho the PRICE_PROPOSAL va RESCHEDULE_PROPOSAL. REJECTED va WITHDRAWN
 * tach rieng tu 2026-10-12 (yeu cau nguoi dung, xem ChatService.rejectPriceProposal() vs
 * withdrawPriceProposal()) - REJECTED la bi DOI PHUONG tu choi, WITHDRAWN la CHINH nguoi tao
 * thu hoi. Truoc do ca 2 dung chung REJECTED nen badge phai dung chung 1 nhan trung lap.
 */
export function ProposalStatusBadge({ status, mine, closed = false }: ProposalStatusBadgeProps) {
  if (status === 'ACCEPTED') return <Badge tone="success" icon="check">Đã đồng ý</Badge>
  if (status === 'WITHDRAWN') return <Badge tone="neutral" icon="undo-2">{mine ? 'Bạn đã thu hồi' : 'Đối phương đã thu hồi'}</Badge>
  if (status === 'REJECTED') return <Badge tone="neutral" icon="x">Không còn hiệu lực</Badge>
  if (status === 'EXPIRED') return <Badge tone="neutral" icon="clock">Đã hết hạn</Badge>
  if (closed) return <Badge tone="neutral" icon="lock">Hội thoại đã đóng</Badge>
  return <Badge tone="warning" icon="clock">{mine ? 'Đang chờ đối phương' : 'Chờ bạn quyết định'}</Badge>
}

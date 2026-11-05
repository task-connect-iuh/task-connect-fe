import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import type { ComplaintMessageSummary } from '../../../api/complaint.ts'
import { formatVnd } from '../../chat/chatFormat.ts'
import { TASKER_REFUND_SHARE } from '../complaintFormat.ts'

interface SideColumnProps {
  label: string
  name: string
  amountLabel: string
  amount: number
  commitments: string[]
  accepted: boolean
  acceptedText: string
  pendingText: string
}

/** 1 cot "BEN A/BEN B" trong man soat lai de xuat - liet ke dong tien + cam ket cua moi ben. */
function SideColumn({ label, name, amountLabel, amount, commitments, accepted, acceptedText, pendingText }: SideColumnProps) {
  return (
    <Card tone={accepted ? 'money' : 'plain'} padding="var(--sp-4)" style={{ flex: 1, minWidth: 0 }}>
      <div className="tc-label" style={{ marginBottom: 'var(--sp-1)' }}>{label}</div>
      <strong style={{ fontSize: 'var(--fs-md)', display: 'block', marginBottom: 'var(--sp-3)' }}>{name}</strong>
      <div style={{ marginBottom: 'var(--sp-3)' }}>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{amountLabel}</span>
        <p className="tc-num" style={{ margin: '2px 0 0', fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)' }}>
          {formatVnd(amount)}
        </p>
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
        {commitments.map((item) => (
          <li key={item} className="flex items-start gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.45 }}>
            <Icon name="check" size={14} style={{ flex: 'none', marginTop: 3, color: 'var(--teal-600)' }} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <Badge tone={accepted ? 'success' : 'warning'} icon={accepted ? 'check' : 'clock'} style={{ marginTop: 'var(--sp-3)' }}>
        {accepted ? acceptedText : pendingText}
      </Badge>
    </Card>
  )
}

interface InfoTileProps {
  icon: string
  title: string
  body: string
}

function InfoTile({ icon, title, body }: InfoTileProps) {
  return (
    <div style={{ flex: '1 1 160px', display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
      <div className="flex items-center gap-2">
        <Icon name={icon} size={16} style={{ color: 'var(--teal-600)' }} />
        <strong style={{ fontSize: 'var(--fs-sm)' }}>{title}</strong>
      </div>
      <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>{body}</p>
    </div>
  )
}

/**
 * Man soat lai 1 de xuat hoan tien truoc khi chot - chen giua luc bam "Dong y" tren
 * RefundProposalCard va luc goi acceptComplaintProposal() thuc su (xem KhieuNaiDetailPage.tsx).
 * Khong co du lieu "cam ket" co cau truc tu backend - cac dong cam ket duoi day la suy luan tu
 * business rule da chot (chia 92/8, PayOS, khong mo lai khieu nai sau khi chot), khong phai field
 * rieng cua ComplaintMessageSummary.
 */
export function ProposalReviewPanel({
  proposal,
  posterName,
  taskerName,
  proposerIsPoster,
  bankAccountLabel,
  busy,
  onBack,
  onCounterPropose,
  onAccept,
}: {
  proposal: ComplaintMessageSummary
  posterName: string
  taskerName: string
  proposerIsPoster: boolean
  bankAccountLabel: string | null
  busy: boolean
  onBack: () => void
  onCounterPropose: () => void
  onAccept: () => void
}) {
  const amount = proposal.proposalAmount ?? 0
  const taskerShare = Math.round(amount * TASKER_REFUND_SHARE)
  const platformShare = amount - taskerShare
  const proposerName = proposerIsPoster ? posterName : taskerName

  return (
    <Card padding="var(--sp-5)">
      <div className="tc-label" style={{ marginBottom: 'var(--sp-1)' }}>SOÁT LẠI TRƯỚC KHI CHỐT</div>
      <strong style={{ fontSize: 'var(--fs-lg)', display: 'block', marginBottom: 'var(--sp-1)' }}>
        Kiểm tra mỗi bên nhận gì và trả gì
      </strong>
      <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
        Sau khi chốt, khiếu nại chuyển sang đã thống nhất và không thể mời Admin phân xử nữa.
      </p>

      <div className="flex items-stretch gap-3" style={{ marginBottom: 'var(--sp-4)', flexWrap: 'wrap' }}>
        <SideColumn
          label="BÊN A · NGƯỜI ĐĂNG VIỆC"
          name={posterName}
          amountLabel="Nhận hoàn tiền"
          amount={amount}
          commitments={[
            bankAccountLabel ? `Nhận vào ${bankAccountLabel}` : 'Nhận hoàn tiền vào tài khoản đã chọn',
            'Không mở khiếu nại mới cho booking này sau khi chốt',
          ]}
          accepted={proposerIsPoster}
          acceptedText="Đã đồng ý"
          pendingText="Đang chờ xác nhận"
        />

        <div className="flex flex-col items-center justify-center gap-1" style={{ flex: '0 0 72px' }}>
          <span
            style={{
              width: 40, height: 40, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--money-tint)', color: 'var(--amber-700)', border: 'var(--bw) solid var(--amber-400)',
            }}
          >
            <Icon name="repeat" size={18} />
          </span>
          <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--amber-700)', textAlign: 'center' }}>
            TaskConnect hoàn {formatVnd(platformShare)} phí
          </span>
        </div>

        <SideColumn
          label="BÊN B · TASKER"
          name={taskerName}
          amountLabel="Phần phải trả"
          amount={taskerShare}
          commitments={[
            'Thanh toán qua PayOS sau khi chốt',
            'Chưa thanh toán đúng hạn sẽ bị trừ vào lần giải ngân kế tiếp',
          ]}
          accepted={!proposerIsPoster}
          acceptedText="Đã đồng ý"
          pendingText="Đang chờ xác nhận"
        />
      </div>

      <div
        style={{
          borderTop: 'var(--bw-hair) solid var(--border-subtle)',
          paddingTop: 'var(--sp-4)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--sp-3)',
        }}
      >
        <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
          Đề xuất từ {proposerName}{proposal.body ? ` — "${proposal.body}"` : ''}. Chờ bạn xác nhận để chốt.
        </p>
        <div className="flex gap-2 flex-wrap justify-end">
          <Button variant="secondary" disabled={busy} onClick={onBack}>Quay lại thương lượng</Button>
          <Button variant="secondary" icon="hand-coins" disabled={busy} onClick={onCounterPropose}>Đề xuất mức khác</Button>
          <Button variant="money" icon="check" disabled={busy} onClick={onAccept}>
            {busy ? 'Đang chốt…' : 'Chấp thuận'}
          </Button>
        </div>
      </div>

      <div
        className="flex gap-4 flex-wrap"
        style={{ marginTop: 'var(--sp-4)', paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
      >
        <InfoTile
          icon="percent"
          title="Chia tiền thế nào"
          body={`${taskerName} trả ${Math.round(TASKER_REFUND_SHARE * 100)}% số tiền hoàn, TaskConnect bù phần phí còn lại.`}
        />
        <InfoTile
          icon="clock"
          title="Khi nào bạn nhận tiền"
          body="Sau khi chốt, Tasker thanh toán qua PayOS, tiền chuyển về tài khoản đã chọn."
        />
        <InfoTile
          icon="lock"
          title="Sau khi chốt"
          body="Khiếu nại đóng lại, không mời Admin phân xử được nữa cho booking này."
        />
      </div>
    </Card>
  )
}

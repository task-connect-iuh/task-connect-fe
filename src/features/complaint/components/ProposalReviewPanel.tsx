import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import type { ComplaintMessageSummary } from '../../../api/complaint.ts'
import type { PaymentMethod } from '../../../api/tasks.ts'
import { formatChatTime, formatVnd } from '../../chat/chatFormat.ts'
import { splitRefundShare } from '../complaintFormat.ts'

interface SideColumnProps {
  label: string
  name: string
  amountLabel: string
  amount: number
  commitments: string[]
  accepted: boolean
  acceptedAt: string
  // Them 2026-11-10 (rework) - an het khoi so tien khi la de xuat lam lai (khong co dong tien),
  // va doi icon "check" thanh "+" cho giong todo-list hang muc can lam lai (phan hoi nguoi dung).
  hideAmount?: boolean
  commitmentIcon?: string
}

/** 1 cot "BEN A/BEN B" trong man soat lai de xuat - liet ke dong tien + cam ket cua moi ben, tag
 * trang thai o goc tren phai va thanh footer nen xanh la nhat khi da chap thuan (theo mockup). */
function SideColumn({ label, name, amountLabel, amount, commitments, accepted, acceptedAt, hideAmount, commitmentIcon = 'check' }: SideColumnProps) {
  return (
    <Card
      padding="0"
      style={{
        flex: 1, minWidth: 0, overflow: 'hidden',
        borderStyle: accepted ? 'solid' : 'dashed',
        borderColor: accepted ? 'var(--teal-300)' : 'var(--border)',
      }}
    >
      <div style={{ padding: 'var(--sp-4)' }}>
        <div className="flex items-start justify-between gap-2" style={{ marginBottom: 'var(--sp-1)' }}>
          <div className="tc-label">{label}</div>
          <span
            className="flex items-center gap-1"
            style={{
              flex: 'none', fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', padding: '2px var(--sp-2)',
              borderRadius: 'var(--r-pill)',
              border: `var(--bw-hair) ${accepted ? 'solid' : 'dashed'} ${accepted ? 'var(--teal-300)' : 'var(--border)'}`,
              background: accepted ? 'var(--success-tint)' : 'transparent',
              color: accepted ? 'var(--teal-700)' : 'var(--text-muted)',
            }}
          >
            <Icon name={accepted ? 'check' : 'lock'} size={11} />
            {accepted ? 'Đã chấp thuận' : 'Chưa chấp thuận'}
          </span>
        </div>
        <strong style={{ fontSize: 'var(--fs-md)', display: 'block', marginBottom: 'var(--sp-3)' }}>{name}</strong>
        {!hideAmount && (
          <div style={{ marginBottom: 'var(--sp-3)' }}>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{amountLabel}</span>
            <p className="tc-num" style={{ margin: '2px 0 0', fontSize: 'var(--fs-amount)', fontWeight: 'var(--fw-black)', color: 'var(--amber-700)' }}>
              {formatVnd(amount)}
            </p>
          </div>
        )}
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
          {commitments.map((item) => (
            <li key={item} className="flex items-start gap-2" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.45 }}>
              {commitmentIcon === 'plus'
                ? <span style={{ flex: 'none', width: 14, textAlign: 'center', fontWeight: 'var(--fw-bold)', color: 'var(--teal-600)' }}>+</span>
                : <Icon name="check" size={14} style={{ flex: 'none', marginTop: 3, color: 'var(--teal-600)' }} />}
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      <div
        className="flex items-center gap-2"
        style={{
          padding: 'var(--sp-2) var(--sp-4)',
          borderTop: `var(--bw-hair) ${accepted ? 'solid' : 'dashed'} ${accepted ? 'var(--teal-200)' : 'var(--border)'}`,
          background: accepted ? 'var(--success-tint)' : 'var(--paper-1)',
          color: accepted ? 'var(--teal-700)' : 'var(--text-muted)',
          fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)',
        }}
      >
        <Icon name={accepted ? 'check' : 'lock'} size={12} />
        {accepted ? `${name} đã chấp thuận · ${formatChatTime(acceptedAt)}` : `${name} chưa chấp thuận`}
      </div>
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
  paymentMethod,
  busy,
  onBack,
  onReject,
  onAccept,
}: {
  proposal: ComplaintMessageSummary
  posterName: string
  taskerName: string
  proposerIsPoster: boolean
  bankAccountLabel: string | null
  paymentMethod: PaymentMethod | null
  busy: boolean
  onBack: () => void
  onReject: () => void
  onAccept: () => void
}) {
  const redo = proposal.isRedoOffer
  const amount = proposal.proposalAmount ?? 0
  const { taskerShare, platformShare } = splitRefundShare(amount, paymentMethod)
  const proposerName = proposerIsPoster ? posterName : taskerName
  const reworkItems = proposal.reworkItems ?? []

  return (
    <Card padding="var(--sp-5)">
      <div className="tc-label" style={{ marginBottom: 'var(--sp-1)' }}>SOÁT LẠI TRƯỚC KHI CHỐT</div>
      <strong style={{ fontSize: 'var(--fs-lg)', display: 'block', marginBottom: 'var(--sp-1)' }}>
        {redo ? 'Kiểm tra nội dung cần làm lại' : 'Kiểm tra mỗi bên nhận gì và trả gì'}
      </strong>
      <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
        Sau khi chốt, khiếu nại chuyển sang đã thống nhất và không thể mời Admin phân xử nữa.
      </p>

      {redo ? (
        <div className="flex items-stretch gap-3" style={{ marginBottom: 'var(--sp-4)', flexWrap: 'wrap' }}>
          <SideColumn
            label="BÊN A · NGƯỜI ĐĂNG VIỆC"
            name={posterName}
            amountLabel=""
            amount={0}
            hideAmount
            commitmentIcon="plus"
            commitments={reworkItems.length > 0 ? reworkItems : ['Chưa liệt kê hạng mục cần làm lại.']}
            accepted={proposerIsPoster}
            acceptedAt={proposal.createdAt}
          />

          <div className="flex flex-col items-center justify-center gap-1" style={{ flex: '0 0 72px' }}>
            <span
              style={{
                width: 40, height: 40, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'var(--brand-tint)', color: 'var(--teal-700)', border: 'var(--bw) solid var(--teal-300)',
              }}
            >
              <Icon name="refresh-cw" size={18} />
            </span>
            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--teal-700)', textAlign: 'center' }}>
              Làm lại, không hoàn tiền
            </span>
          </div>

          <SideColumn
            label="BÊN B · TASKER"
            name={taskerName}
            amountLabel=""
            amount={0}
            hideAmount
            commitmentIcon="plus"
            commitments={reworkItems.length > 0 ? reworkItems.map((item) => `Cam kết hoàn thành: ${item}`) : ['Cam kết làm lại phần việc theo thoả thuận.']}
            accepted={!proposerIsPoster}
            acceptedAt={proposal.createdAt}
          />
        </div>
      ) : (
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
            acceptedAt={proposal.createdAt}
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
              'Chưa thanh toán đúng hạn sẽ bị trừ vào lần thanh toán kế tiếp',
            ]}
            accepted={!proposerIsPoster}
            acceptedAt={proposal.createdAt}
          />
        </div>
      )}

      <div
        style={{
          borderTop: 'var(--bw-hair) solid var(--border-subtle)',
          paddingTop: 'var(--sp-4)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--sp-3)',
        }}
      >
        {redo ? (
          <p className="flex items-center gap-1" style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            {proposal.body && <Icon name="calendar" size={14} />}
            Đề xuất từ {proposerName}{proposal.body ? ` — ${proposal.body}` : ''}. Chờ bạn xác nhận để chốt.
          </p>
        ) : (
          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            Đề xuất từ {proposerName}{proposal.body ? ` — "${proposal.body}"` : ''}. Chờ bạn xác nhận để chốt.
          </p>
        )}
        <div className="flex gap-2 flex-wrap justify-end">
          <Button variant="secondary" disabled={busy} onClick={onBack}>Quay lại thương lượng</Button>
          <Button variant="danger" icon="x" disabled={busy} onClick={onReject}>Từ chối</Button>
          <Button variant="money" icon="check" disabled={busy} onClick={onAccept}>
            {busy ? 'Đang chốt…' : 'Chấp thuận'}
          </Button>
        </div>
      </div>

      <div
        className="flex gap-4 flex-wrap"
        style={{ marginTop: 'var(--sp-4)', paddingTop: 'var(--sp-4)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}
      >
        {redo ? (
          <>
            <InfoTile
              icon="refresh-cw"
              title="Tasker cần làm gì"
              body="Tasker thực hiện lại phần việc theo nội dung đã thống nhất, không có khoản hoàn tiền nào."
            />
            <InfoTile
              icon="clock"
              title="Khi nào hoàn tất"
              body="Theo dõi tiến độ làm lại trực tiếp với Tasker ngoài khiếu nại này."
            />
            <InfoTile
              icon="lock"
              title="Sau khi chốt"
              body="Khiếu nại đóng lại, không mời Admin phân xử được nữa cho booking này."
            />
          </>
        ) : (
          <>
            <InfoTile
              icon="percent"
              title="Chia tiền thế nào"
              body={paymentMethod === 'FEE_ONLY_ESCROW'
                ? `Thanh toán tiền mặt — ${taskerName} trả lại toàn bộ số tiền hoàn, TaskConnect không hoàn phí.`
                : `${taskerName} trả 92% số tiền hoàn, TaskConnect bù phần phí còn lại.`}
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
          </>
        )}
      </div>
    </Card>
  )
}

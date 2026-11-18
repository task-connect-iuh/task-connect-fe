import { useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { Textarea } from '@ds/components/forms/Textarea'
import type { TaskResponse } from '../../api/tasks.ts'
import { DialogViewport } from '../../components/DialogViewport.tsx'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, formatThousandVnd } from '../../utils/taskForm.ts'
import { useLockBodyScroll } from '../../utils/useLockBodyScroll.ts'

interface InviteTaskerDialogProps {
  /** Ten + anh dai dien cua Tasker duoc moi - chi de hien thi, khong anh huong payload. */
  taskerName: string
  taskerAvatarUrl: string | null
  task: TaskResponse
  /**
   * Han phan hoi cua loi moi, gio - doc tu /system-parameters (invite_expiry_hours), KHONG
   * hardcode. null khi chua tai xong, luc do an han cau nhac han phan hoi.
   */
  inviteExpiryHours: number | null
  busy: boolean
  onClose: () => void
  /** message/proposedPrice deu tuy chon - truyen undefined khi Poster de trong. */
  onSubmit: (payload: { message?: string; proposedPrice?: number }) => void
}

/**
 * Modal "Mời làm việc này" - buoc nhap loi nhan + gia de nghi truoc khi goi inviteTasker()
 * (them 2026-11-16, hop nhat luong moi: truoc dot nay nut "Mời" goi API ngay 1 click, khong co
 * cach nao gui kem loi nhan hay gia du BE da nhan ca 2 field tu lau - xem InviteTaskerRequest).
 * Quy uoc nhap gia theo NGHIN DONG, gioi han BUDGET_MIN/MAX_THOUSAND, giong het form dang viec
 * va ProposePriceDialog (TaskDetailPage.tsx) de Poster khong phai doi don vi giua cac man.
 * Gia de nghi di qua kenh chat nhu 1 PRICE_PROPOSAL ngay khi mo kenh (khong luu thang vao don),
 * nen de trong van moi duoc - luc do 2 ben tu thuong luong gia trong chat sau.
 */
export function InviteTaskerDialog({
  taskerName, taskerAvatarUrl, task, inviteExpiryHours, busy, onClose, onSubmit,
}: InviteTaskerDialogProps) {
  useLockBodyScroll(true)
  // Mac dinh lay ngan sach da dang cua viec (doi sang nghin dong) - Poster chi can sua khi muon
  // de nghi muc khac. Viec "thoa thuan" (budgetAmount null) thi de trong.
  const [amountThousand, setAmountThousand] = useState(
    task.budgetAmount != null ? String(Math.round(task.budgetAmount / 1000)) : '',
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  /** Kiem tra gia (neu co nhap) roi goi onSubmit - bo trong gia la hop le, khong bat loi. */
  const handleSubmit = () => {
    if (!amountThousand.trim()) {
      onSubmit({ message: message.trim() || undefined })
      return
    }
    const value = Number(amountThousand)
    if (Number.isNaN(value) || value < BUDGET_MIN_THOUSAND || value > BUDGET_MAX_THOUSAND) {
      setError(`Mức giá phải từ ${(BUDGET_MIN_THOUSAND * 1000).toLocaleString('vi-VN')} đ đến ${(BUDGET_MAX_THOUSAND * 1000).toLocaleString('vi-VN')} đ.`)
      return
    }
    onSubmit({ message: message.trim() || undefined, proposedPrice: value * 1000 })
  }

  return (
    <DialogViewport>
      <Dialog
        title="Mời làm việc này"
        subtitle={`Lời mời gửi tới ${taskerName} cho việc "${task.title}"`}
        onClose={onClose}
        footer={(
          <>
            <Button variant="secondary" style={{ flex: 1 }} onClick={onClose} disabled={busy}>Huỷ</Button>
            <Button icon="send" style={{ flex: 2 }} onClick={handleSubmit} disabled={busy}>
              {busy ? 'Đang gửi…' : 'Gửi lời mời'}
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={taskerName} src={taskerAvatarUrl ?? undefined} size={44} />
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: 'var(--fs-body)', display: 'block' }}>{taskerName}</strong>
              {inviteExpiryHours != null && (
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  Họ có {inviteExpiryHours} giờ để phản hồi, sau đó lời mời tự hết hạn.
                </span>
              )}
            </div>
          </div>

          <Field
            label="Giá bạn đề nghị"
            hint={amountThousand ? formatThousandVnd(amountThousand) : 'Để trống nếu muốn thương lượng giá trong tin nhắn.'}
            error={error}
          >
            <Input
              numeric inputMode="numeric" suffix="nghìn đ"
              value={amountThousand}
              onChange={(e) => { setAmountThousand(e.target.value.replace(/\D/g, '')); setError('') }}
              disabled={busy}
              error={!!error}
            />
          </Field>

          <Field label="Lời nhắn" hint="Nói rõ việc cần làm và lý do bạn chọn người này.">
            <Textarea rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} disabled={busy} />
          </Field>

          <Alert tone="info" title="Mời không phải là giao việc">
            Lời mời tạo một ứng viên chờ Tasker chấp nhận. Sau khi họ chấp nhận, bạn vẫn phải bấm
            "Chọn người này" và chọn phương thức thanh toán mới thành giao việc thật.
          </Alert>
        </div>
      </Dialog>
    </DialogViewport>
  )
}

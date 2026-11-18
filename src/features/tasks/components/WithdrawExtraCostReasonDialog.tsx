import { useState } from 'react'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { Select } from '@ds/components/forms/Select'
import { Textarea } from '@ds/components/forms/Textarea'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { EXTRA_COST_WITHDRAW_REASON_LABEL, type ExtraCostBatch, type ExtraCostWithdrawReason } from '../../../api/tasks.ts'

const REASON_OPTIONS = Object.entries(EXTRA_COST_WITHDRAW_REASON_LABEL).map(([value, label]) => ({ value, label }))

interface WithdrawExtraCostReasonDialogProps {
  batch: ExtraCostBatch
  busy: boolean
  onClose: () => void
  onSubmit: (reason: { reasonCode: ExtraCostWithdrawReason; reasonNote?: string }) => void
}

/**
 * Modal "Huỷ khoản phát sinh" cho 1 batch đang APPROVED (mo hinh khoang gia + xac nhan, quyet dinh
 * nguoi dung 2026-10-29) - khac luc Thu hoi batch dang PENDING (ly do tuy chon, khong can modal
 * nay), batch da APPROVED BAT BUOC chon ly do - ly do OTHER bat buoc nhap them ghi chu. Sau khi
 * huy, Tasker dang lai duoc 1 batch moi voi khoang gia khac (xem ExtraCostDialog.tsx).
 */
export function WithdrawExtraCostReasonDialog({ batch, busy, onClose, onSubmit }: WithdrawExtraCostReasonDialogProps) {
  useLockBodyScroll(true)
  const [reasonCode, setReasonCode] = useState<ExtraCostWithdrawReason>('OUT_OF_STOCK')
  const [reasonNote, setReasonNote] = useState('')
  const needsNote = reasonCode === 'OTHER'
  const canSubmit = !needsNote || reasonNote.trim().length > 0

  return (
    <DialogViewport>
      <Dialog
        title="Huỷ khoản phát sinh"
        subtitle={`"${batch.items[0]?.name ?? ''}" đã được duyệt khoảng giá — chọn lý do huỷ, bạn có thể đăng lại khoản mới với khoảng giá khác.`}
        onClose={onClose}
        footer={
          <div className="flex gap-3 justify-end" style={{ width: '100%' }}>
            <Button variant="secondary" onClick={onClose} disabled={busy}>Đóng</Button>
            <Button
              variant="danger" icon="undo-2" disabled={busy || !canSubmit}
              onClick={() => onSubmit({ reasonCode, reasonNote: reasonNote.trim() || undefined })}
            >
              {busy ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Lý do huỷ" required>
            <Select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as ExtraCostWithdrawReason)}
              disabled={busy}
              options={REASON_OPTIONS}
            />
          </Field>
          {needsNote && (
            <Field label="Ghi chú" required hint="Bắt buộc khi chọn “Khác”.">
              <Textarea
                rows={2} value={reasonNote} onChange={(e) => setReasonNote(e.target.value)} disabled={busy}
                placeholder="Vd: cửa hàng đổi mẫu khác không đúng thoả thuận"
              />
            </Field>
          )}
        </div>
      </Dialog>
    </DialogViewport>
  )
}

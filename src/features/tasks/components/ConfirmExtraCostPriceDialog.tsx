import { useRef, useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import type { ConfirmExtraCostItemPrice, ExtraCostBatch } from '../../../api/tasks.ts'
import { uploadExtraCostImage } from '../extraCostImageUpload.ts'
import { formatVnd } from '../../chat/chatFormat.ts'

interface ItemDraft {
  actualThousand: string
  receiptPhotoUrl?: string
  uploading: boolean
}

interface ConfirmExtraCostPriceDialogProps {
  applicationId: string
  batch: ExtraCostBatch
  busy: boolean
  onClose: () => void
  onSubmit: (items: ConfirmExtraCostItemPrice[]) => void
}

/**
 * Modal "Xac nhan gia thuc te" (mo hinh khoang gia + xac nhan, quyet dinh nguoi dung 2026-10-29) -
 * Tasker nhap gia thuc te cho tung khoan cua 1 batch da duoc Poster duyet khoang gia (APPROVED),
 * bat buoc nam trong [minAmount, maxAmount] cua tung khoan va bat buoc anh hoa don - khac anh minh
 * chung luc dang (ExtraCostDialog.tsx) la tuy chon. Gui xong batch chuyen CONFIRMED, tong tien thuc
 * te moi duoc cong vao "Tong Poster phai tra" (xem ExtraCostBreakdownCard.tsx).
 */
export function ConfirmExtraCostPriceDialog({
  applicationId, batch, busy, onClose, onSubmit,
}: ConfirmExtraCostPriceDialogProps) {
  useLockBodyScroll(true)
  const [drafts, setDrafts] = useState<ItemDraft[]>(
    batch.items.map(() => ({ actualThousand: '', receiptPhotoUrl: undefined, uploading: false })),
  )
  const [uploadItemIndex, setUploadItemIndex] = useState<number | null>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)

  const updateDraft = (index: number, patch: Partial<ItemDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)))
  }

  const handlePickReceipt = (index: number) => {
    setUploadItemIndex(index)
    photoInputRef.current?.click()
  }

  const handleReceiptSelected = (file: File | undefined) => {
    if (!file || uploadItemIndex == null) return
    const index = uploadItemIndex
    updateDraft(index, { uploading: true })
    uploadExtraCostImage(applicationId, file)
      .then((receiptPhotoUrl) => updateDraft(index, { receiptPhotoUrl, uploading: false }))
      .catch(() => {
        updateDraft(index, { uploading: false })
        useToastStore.getState().pushToast('danger', 'Tải ảnh hoá đơn lên thất bại, thử lại sau.')
      })
  }

  // Ngoai khoang [minAmount, maxAmount] cua dung khoan do - validate ngay khi nhap, khop UI mock.
  const isOutOfRange = (index: number) => {
    const draft = drafts[index]
    if (!draft.actualThousand.trim()) return false
    const n = Number(draft.actualThousand) * 1000
    const item = batch.items[index]
    return Number.isNaN(n) || n < item.minAmount || n > item.maxAmount
  }

  const canSubmit = batch.items.every((_, i) => {
    const draft = drafts[i]
    return draft.actualThousand.trim() !== '' && !isOutOfRange(i) && !!draft.receiptPhotoUrl && !draft.uploading
  })

  const handleSubmit = () => {
    const items: ConfirmExtraCostItemPrice[] = batch.items.map((item, i) => ({
      itemId: item.id,
      actualAmount: Number(drafts[i].actualThousand) * 1000,
      receiptPhotoUrl: drafts[i].receiptPhotoUrl!,
    }))
    onSubmit(items)
  }

  return (
    <DialogViewport>
      <Dialog
        title="Xác nhận giá thực tế"
        subtitle="Nhập đúng giá trên hoá đơn cho từng khoản — phải nằm trong khoảng Poster đã duyệt."
        onClose={onClose}
        footer={
          <div className="flex gap-3 justify-end" style={{ width: '100%' }}>
            <Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button>
            <Button icon="check" onClick={handleSubmit} disabled={busy || !canSubmit}>
              {busy ? 'Đang gửi…' : 'Gửi xác nhận giá'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4" style={{ maxHeight: '55vh', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}>
          {batch.items.map((item, index) => {
            const draft = drafts[index]
            const bad = isOutOfRange(index)
            const rangeLabel = `${formatVnd(item.minAmount)} – ${formatVnd(item.maxAmount)}`
            return (
              <div key={item.id} className="flex flex-col gap-3" style={{ border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
                <div className="flex items-center justify-between gap-2">
                  <strong style={{ fontSize: 'var(--fs-sm)' }}>{item.name}</strong>
                  <span className="tc-label">Khoảng đã duyệt {rangeLabel}</span>
                </div>
                <Field label="Giá thực tế" required error={bad ? `Giá phải trong khoảng ${rangeLabel}.` : undefined}>
                  <Input
                    numeric inputMode="numeric" suffix="nghìn đ"
                    value={draft.actualThousand}
                    onChange={(e) => updateDraft(index, { actualThousand: e.target.value.replace(/\D/g, '') })}
                    disabled={busy}
                    error={bad}
                  />
                </Field>
                <div className="flex items-center gap-3">
                  <Button
                    variant="secondary" icon="receipt" onClick={() => handlePickReceipt(index)}
                    disabled={busy || draft.uploading}
                  >
                    {draft.uploading ? 'Đang tải ảnh…' : draft.receiptPhotoUrl ? 'Đổi ảnh hoá đơn' : 'Tải ảnh hoá đơn (bắt buộc)'}
                  </Button>
                  {draft.receiptPhotoUrl && !draft.uploading && <Badge tone="success" icon="check">Đã đính kèm hoá đơn</Badge>}
                </div>
              </div>
            )
          })}
          <Alert tone="info" title="Sau khi xác nhận">
            Khoản này sẽ cộng đúng giá thật vào tổng Poster phải trả — không còn ở dạng khoảng giá.
          </Alert>
        </div>
        <input
          ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }}
          onChange={(e) => { handleReceiptSelected(e.target.files?.[0]); e.target.value = '' }}
        />
      </Dialog>
    </DialogViewport>
  )
}

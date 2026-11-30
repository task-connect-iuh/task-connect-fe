import { useRef, useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { IconButton } from '@ds/components/core/IconButton'
import { Input } from '@ds/components/forms/Input'
import { Textarea } from '@ds/components/forms/Textarea'
import { QuickAmountChips } from '../../../components/QuickAmountChips.tsx'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import type { ExtraCostItemInput } from '../../../api/tasks.ts'
import { uploadExtraCostImage } from '../extraCostImageUpload.ts'
import { formatVnd } from '../../chat/chatFormat.ts'

// Nguong moi khoan "Chi phi phat sinh" - khop dung @Min/@Max cua ExtraCostItemInput.java (BE).
const EXTRA_COST_ITEM_MIN_THOUSAND = 10
const EXTRA_COST_ITEM_MAX_THOUSAND = 10_000
const AMOUNT_RANGE_MESSAGE = `Mỗi khoản phải từ ${formatVnd(EXTRA_COST_ITEM_MIN_THOUSAND * 1000)} đến ${formatVnd(EXTRA_COST_ITEM_MAX_THOUSAND * 1000)}.`

interface ExtraCostRow {
  name: string
  min: string
  max: string
  photoUrl?: string
  uploading: boolean
}

interface ExtraCostDialogProps {
  applicationId: string
  busy: boolean
  onClose: () => void
  onSubmit: (note: string | undefined, items: ExtraCostItemInput[]) => void
}

/**
 * Modal "Chi phí phát sinh" (quyet dinh nguoi dung 2026-10-02) - tach thanh component dung chung
 * (2026-10-14, yeu cau nguoi dung) de dung duoc ca o InboxPage.tsx (nut trong composer) lan
 * PostAssignmentFlow.tsx (nut canh "Báo đã xong" o sub-stage 'working', xem Javadoc o do). Cho
 * phep gom NHIEU khoan trong 1 lan dang (moi khoan: ten + khoang gia min/max bat buoc, anh tuy
 * chon qua uploadExtraCostImage) - mot batch gui 1 lan, khong sua tung khoan sau khi da dang (chi
 * Thu hoi ca batch roi dang lai, xem Javadoc BE TaskExtraCostBatch).
 *
 * <p>Doi tu 1 so tien duy nhat sang khoang gia (quyet dinh nguoi dung 2026-10-29) - Poster duyet
 * khoang gia nay truoc, Tasker di mua roi xac nhan gia thuc te sau (xem ConfirmExtraCostPriceDialog.tsx).
 */
export function ExtraCostDialog({ applicationId, busy, onClose, onSubmit }: ExtraCostDialogProps) {
  useLockBodyScroll(true)
  const [rows, setRows] = useState<ExtraCostRow[]>([{ name: '', min: '', max: '', photoUrl: undefined, uploading: false }])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [uploadRowIndex, setUploadRowIndex] = useState<number | null>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)

  const updateRow = (index: number, patch: Partial<ExtraCostRow>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }
  const addRow = () => setRows((prev) => [...prev, { name: '', min: '', max: '', photoUrl: undefined, uploading: false }])
  const removeRow = (index: number) => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev))

  const handlePickPhoto = (index: number) => {
    setUploadRowIndex(index)
    photoInputRef.current?.click()
  }

  const handlePhotoSelected = (file: File | undefined) => {
    if (!file || uploadRowIndex == null) return
    const index = uploadRowIndex
    updateRow(index, { uploading: true })
    uploadExtraCostImage(applicationId, file)
      .then((photoUrl) => updateRow(index, { photoUrl, uploading: false }))
      .catch(() => {
        updateRow(index, { uploading: false })
        useToastStore.getState().pushToast('danger', 'Tải ảnh lên thất bại, thử lại sau.')
      })
  }

  const handleSubmit = () => {
    const items: ExtraCostItemInput[] = []
    for (const row of rows) {
      const minThousand = Number(row.min)
      const maxThousand = Number(row.max)
      if (!row.name.trim()) {
        setError('Mỗi khoản cần có tên.')
        return
      }
      if (!row.min.trim() || !row.max.trim() || Number.isNaN(minThousand) || Number.isNaN(maxThousand)
        || minThousand < EXTRA_COST_ITEM_MIN_THOUSAND || maxThousand > EXTRA_COST_ITEM_MAX_THOUSAND) {
        setError(AMOUNT_RANGE_MESSAGE)
        return
      }
      if (maxThousand < minThousand) {
        setError('Giá cao nhất phải lớn hơn hoặc bằng giá thấp nhất.')
        return
      }
      items.push({
        name: row.name.trim(), minAmount: minThousand * 1000, maxAmount: maxThousand * 1000, photoUrl: row.photoUrl,
      })
    }
    onSubmit(note.trim() || undefined, items)
  }

  // True khi da nhap mot gia tri (khac rong) nhung ngoai khoang 10.000 d - 10.000.000 d - rong
  // chua tinh la sai (chua go gi thi khong bao do), de khop dung yeu cau "nhap vao thi bao do
  // ngay, khong doi den luc bam Gui" (nguoi dung 2026-10-03).
  const isAmountOutOfRange = (amount: string) => {
    if (!amount.trim()) return false
    const n = Number(amount)
    return Number.isNaN(n) || n < EXTRA_COST_ITEM_MIN_THOUSAND || n > EXTRA_COST_ITEM_MAX_THOUSAND
  }
  // Rieng cho cot "Gia cao nhat" - ngoai khoang chung con phai >= gia thap nhat da nhap.
  const isMaxBelowMin = (row: ExtraCostRow) => {
    if (!row.min.trim() || !row.max.trim()) return false
    const min = Number(row.min)
    const max = Number(row.max)
    return !Number.isNaN(min) && !Number.isNaN(max) && max < min
  }
  const hasOutOfRangeRow = rows.some((row) => isAmountOutOfRange(row.min) || isAmountOutOfRange(row.max) || isMaxBelowMin(row))

  return (
    <DialogViewport>
      <Dialog
        title="Chi phí phát sinh"
        subtitle="Ghi lại khoản bạn đã ứng trước mua vật tư hoặc công làm phát sinh — Poster xem và duyệt ngay trong hội thoại"
        onClose={onClose}
        footer={
          <div className="flex gap-3 justify-end" style={{ width: '100%' }}>
            <Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button>
            <Button icon="receipt" onClick={handleSubmit} disabled={busy || hasOutOfRangeRow}>
              {busy ? 'Đang gửi…' : 'Đăng chi phí phát sinh'}
            </Button>
          </div>
        }
      >
        {/* Noi dung co the dai (nhieu khoan) - gioi han chieu cao va cho cuon rieng, tranh dialog
            cao qua man hinh che mat tieu de/nut hanh dong (nguoi dung bao cao 2026-10-03). Nut
            Huy/Dang chuyen sang footer cua Dialog de luon co dinh, thay vi cuon theo noi dung. */}
        <div className="flex flex-col gap-4" style={{ maxHeight: '55vh', overflowY: 'auto', paddingRight: 'var(--sp-1)' }}>
          {rows.map((row, index) => (
            <div key={index} className="flex flex-col gap-3" style={{ border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
              <div className="flex gap-2 items-start">
                <div className="flex-1">
                  <Field label="Tên khoản" required>
                    <Input
                      value={row.name}
                      onChange={(e) => updateRow(index, { name: e.target.value })}
                      disabled={busy}
                      placeholder="Vd: Cụm vòi rửa gắn tường mới"
                    />
                  </Field>
                </div>
                {rows.length > 1 && (
                  <IconButton
                    icon="trash-2" label="Xoá khoản" title="Xoá khoản" size="sm" variant="ghost"
                    onClick={() => removeRow(index)} disabled={busy}
                    style={{ marginTop: 26, color: 'var(--danger)' }}
                  />
                )}
              </div>
              <div className="flex flex-col gap-3">
                <Field
                  label="Giá thấp nhất" required
                  error={isAmountOutOfRange(row.min) ? AMOUNT_RANGE_MESSAGE : undefined}
                  hint={!isAmountOutOfRange(row.min) && row.min ? formatVnd(Number(row.min) * 1000) : undefined}
                >
                  <Input
                    numeric inputMode="numeric" suffix="nghìn đ"
                    value={row.min}
                    onChange={(e) => updateRow(index, { min: e.target.value.replace(/\D/g, '') })}
                    disabled={busy}
                    error={isAmountOutOfRange(row.min)}
                  />
                  <QuickAmountChips value={row.min} onChange={(min) => updateRow(index, { min })} disabled={busy} />
                </Field>
                <Field
                  label="Giá cao nhất" required
                  error={isAmountOutOfRange(row.max) || isMaxBelowMin(row) ? AMOUNT_RANGE_MESSAGE : undefined}
                  hint={!isAmountOutOfRange(row.max) && !isMaxBelowMin(row) && row.max ? formatVnd(Number(row.max) * 1000) : undefined}
                >
                  <Input
                    numeric inputMode="numeric" suffix="nghìn đ"
                    value={row.max}
                    onChange={(e) => updateRow(index, { max: e.target.value.replace(/\D/g, '') })}
                    disabled={busy}
                    error={isAmountOutOfRange(row.max) || isMaxBelowMin(row)}
                  />
                  <QuickAmountChips value={row.max} onChange={(max) => updateRow(index, { max })} disabled={busy} />
                </Field>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  variant="secondary" icon="image" onClick={() => handlePickPhoto(index)}
                  disabled={busy || row.uploading}
                >
                  {row.uploading ? 'Đang tải ảnh…' : row.photoUrl ? 'Đổi ảnh' : 'Thêm ảnh minh chứng (tuỳ chọn)'}
                </Button>
                {row.photoUrl && !row.uploading && <Badge tone="success" icon="check">Đã đính kèm ảnh</Badge>}
              </div>
            </div>
          ))}
          {error && <Alert tone="danger" title="Thiếu thông tin">{error}</Alert>}
          <Button variant="ghost" icon="plus" onClick={addRow} disabled={busy} style={{ border: 'var(--bw) solid var(--border)' }}>
            Thêm khoản
          </Button>
          <Field label="Ghi chú chung" hint="Giải thích lý do phát sinh, Poster sẽ thấy ngay trong hội thoại.">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
          </Field>
        </div>
        <input
          ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }}
          onChange={(e) => { handlePhotoSelected(e.target.files?.[0]); e.target.value = '' }}
        />
      </Dialog>
    </DialogViewport>
  )
}

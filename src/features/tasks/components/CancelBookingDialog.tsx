import { useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { cancelApplicationBooking } from '../../../api/tasks.ts'
import { ApiError } from '../../../api/client.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'

interface CancelBookingDialogProps {
  applicationId: string
  isCash: boolean
  onClose: () => void
  onCancelled: () => void
}

/**
 * Poster huy 1 lich hen dang CONFIRMED truoc gio hen (tinh nang moi 2026-11-11, quyet dinh
 * nguoi dung: hoan 100% khong tru phi, khong can ly do, chi xac nhan tranh bam nham - khac
 * CancelTaskDialog.tsx (huy han cong viec, bat buoc ly do)). BE tu kiem tra cua so gio con lai va
 * tra 409 BOOKING_CANCELLATION_WINDOW_EXPIRED neu goi qua sat gio hen - loi do hien thang qua
 * ApiError.message, khong tu tinh lai cua so gio ben FE (tranh lech dong ho/timezone client).
 */
export function CancelBookingDialog({ applicationId, isCash, onClose, onCancelled }: CancelBookingDialogProps) {
  useLockBodyScroll(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleCancel = async () => {
    setBusy(true)
    setError('')
    try {
      await cancelApplicationBooking(applicationId)
      useToastStore.getState().pushToast('success', 'Đã huỷ lịch hẹn.')
      onCancelled()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không huỷ được lịch hẹn. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogViewport>
      <Dialog title="Xác nhận huỷ lịch hẹn" onClose={onClose} style={{ maxWidth: 440 }}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="danger" title="Không huỷ được lịch hẹn">{error}</Alert>}
          <Alert tone="danger" title="Không thể hoàn tác">
            Lịch hẹn và công việc này sẽ bị huỷ hẳn, không tự tìm Tasker khác thay thế.
            {!isCash && ' Toàn bộ số tiền đã tạm giữ sẽ được hoàn 100% về tài khoản bạn đã dùng để chuyển khoản.'}
          </Alert>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" disabled={busy} onClick={onClose}>Để sau</Button>
            <Button variant="danger" icon="trash-2" disabled={busy} onClick={() => void handleCancel()}>
              {busy ? 'Đang huỷ…' : 'Huỷ lịch hẹn'}
            </Button>
          </div>
        </div>
      </Dialog>
    </DialogViewport>
  )
}

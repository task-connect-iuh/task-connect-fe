import { useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { cancelBookingForNoShow } from '../../../api/tasks.ts'
import { ApiError } from '../../../api/client.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'

interface CancelBookingNoShowDialogProps {
  applicationId: string
  isCash: boolean
  onClose: () => void
  onCancelled: () => void
}

/**
 * Poster huy lich hen vi Tasker khong den dung gio hen (V152, 2026-12-17, quyet dinh nguoi dung) -
 * chi goi duoc sau gio hen khi Tasker CHUA bam "Toi da den noi" (travelStatus con CONFIRMED). Khac
 * CancelBookingDialog.tsx (huy som, truoc gio hen, khong ai sai): o day Tasker bi ghi nhan vi pham
 * (UserFacade.recordViolation()) nen can noi ro trong dialog. BE tu kiem tra lai gio hen/trang
 * thai va tra 409 (BOOKING_NOT_YET_DUE_FOR_NO_SHOW/BOOKING_NOT_IN_NO_SHOW_STAGE) neu goi sai luc -
 * loi hien thang qua ApiError.message, khong tu tinh lai dieu kien ben FE.
 */
export function CancelBookingNoShowDialog({ applicationId, isCash, onClose, onCancelled }: CancelBookingNoShowDialogProps) {
  useLockBodyScroll(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleCancel = async () => {
    setBusy(true)
    setError('')
    try {
      await cancelBookingForNoShow(applicationId)
      useToastStore.getState().pushToast('success', 'Đã huỷ lịch hẹn do Tasker không đến.')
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
      <Dialog title="Huỷ lịch hẹn do Tasker không đến" onClose={onClose} style={{ maxWidth: 440 }}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="danger" title="Không huỷ được lịch hẹn">{error}</Alert>}
          <Alert tone="danger" title="Không thể hoàn tác">
            Đã quá giờ hẹn mà Tasker chưa đến nơi. Lịch hẹn và công việc này sẽ bị huỷ hẳn, Tasker sẽ bị ghi nhận vi phạm.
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

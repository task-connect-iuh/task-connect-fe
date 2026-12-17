import { useState } from 'react'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { cancelBookingMidJob } from '../../../api/tasks.ts'
import { ApiError } from '../../../api/client.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'

interface CancelBookingMidJobDialogProps {
  applicationId: string
  onClose: () => void
  onCancelled: () => void
}

/**
 * Tasker tu huy giua chung khi dang MOVING/ARRIVED/WORKING (V152, 2026-12-17, quyet dinh nguoi
 * dung) - khac moi nut huy khac trong luong nay: chinh Tasker la nguoi bam, va se bi ghi nhan vi
 * pham (UserFacade.recordViolation()) ngay sau khi huy, nen dialog phai noi ro hau qua truoc khi
 * xac nhan. BE tra 409 neu booking khong con o 1 trong 3 trang thai nay (vd da bao "Bao da xong").
 */
export function CancelBookingMidJobDialog({ applicationId, onClose, onCancelled }: CancelBookingMidJobDialogProps) {
  useLockBodyScroll(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleCancel = async () => {
    setBusy(true)
    setError('')
    try {
      await cancelBookingMidJob(applicationId)
      useToastStore.getState().pushToast('success', 'Đã huỷ việc đang làm.')
      onCancelled()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không huỷ được việc. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogViewport>
      <Dialog title="Xác nhận huỷ việc đang làm" onClose={onClose} style={{ maxWidth: 440 }}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="danger" title="Không huỷ được việc">{error}</Alert>}
          <Alert tone="danger" title="Không thể hoàn tác">
            Việc này sẽ bị huỷ hẳn, bạn sẽ bị ghi nhận vi phạm và có thể ảnh hưởng đến việc nhận việc sau này.
            Người đăng sẽ được hoàn lại tiền đã tạm giữ.
          </Alert>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" disabled={busy} onClick={onClose}>Để sau</Button>
            <Button variant="danger" icon="trash-2" disabled={busy} onClick={() => void handleCancel()}>
              {busy ? 'Đang huỷ…' : 'Huỷ việc'}
            </Button>
          </div>
        </div>
      </Dialog>
    </DialogViewport>
  )
}

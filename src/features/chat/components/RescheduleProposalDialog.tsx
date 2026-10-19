import { useState } from 'react'
import { Button } from '@ds/components/core/Button'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { Textarea } from '@ds/components/forms/Textarea'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { TimeSelect } from '../../../components/TimeSelect.tsx'
import { useLockBodyScroll } from '../../../utils/useLockBodyScroll.ts'
import { buildScheduledAtIso, splitScheduledAt, tomorrowDateString } from '../../../utils/taskForm.ts'

interface RescheduleProposalDialogProps {
  busy: boolean
  onClose: () => void
  onSubmit: (proposedTimeIso: string, note: string) => void
}

/**
 * Modal "Đề xuất đổi lịch" (UC16 muc 9, chi hien khi task da ASSIGNED - ca 2 phia deu de xuat
 * duoc, khac UC07 Tang 3 chi Poster sua truoc khi ASSIGNED). Dung chung cap ngay/gio +
 * splitScheduledAt/buildScheduledAtIso voi EditTaskDialog.tsx de khong lech quy uoc dinh dang.
 * proposedTime phai o tuong lai (khop @Future tren CreateRescheduleProposalRequest). Tach ra
 * day tu InboxPage.tsx (2026-10-11) de dung chung duoc o PostAssignmentFlow.tsx (nut "Doi gio"
 * canh nut chat sau khi giao viec) - ca 2 noi deu goi createRescheduleProposal() giong nhau.
 */
export function RescheduleProposalDialog({ busy, onClose, onSubmit }: RescheduleProposalDialogProps) {
  useLockBodyScroll(true)
  const [date, setDate] = useState('')
  const [time, setTime] = useState(splitScheduledAt(undefined).time)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = () => {
    if (!date) {
      setError('Chọn ngày muốn đổi sang.')
      return
    }
    const iso = buildScheduledAtIso(date, time)
    if (!iso || new Date(iso).getTime() <= Date.now()) {
      setError('Thời gian mới phải ở tương lai.')
      return
    }
    onSubmit(iso, note.trim())
  }

  return (
    <DialogViewport>
      <Dialog title="Đề xuất đổi lịch" subtitle="Đối phương sẽ thấy đề xuất này ngay trong hội thoại và có thể đồng ý hoặc từ chối" onClose={onClose}>
        <div className="flex flex-col gap-4">
          <Field label="Thời gian mới" required error={error}>
            <div className="flex items-center gap-2 flex-wrap">
              <Input
                type="date"
                min={tomorrowDateString()}
                value={date}
                onChange={(e) => { setDate(e.target.value); setError('') }}
                disabled={busy}
                error={!!error}
                style={{ maxWidth: 200 }}
              />
              <TimeSelect value={time} onChange={setTime} disabled={busy || !date} />
            </div>
          </Field>
          <Field label="Lời nhắn" hint="Giải thích lý do đổi lịch, đối phương sẽ thấy ngay trong hội thoại.">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
          </Field>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button>
            <Button icon="calendar-clock" onClick={handleSubmit} disabled={busy}>
              {busy ? 'Đang gửi…' : 'Gửi đề xuất'}
            </Button>
          </div>
        </div>
      </Dialog>
    </DialogViewport>
  )
}

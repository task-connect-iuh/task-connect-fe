import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { IconButton } from '@ds/components/core/IconButton'
import { Input } from '@ds/components/forms/Input'
import { Radio } from '@ds/components/forms/Radio'
import { Select } from '@ds/components/forms/Select'
import { Textarea } from '@ds/components/forms/Textarea'
import { AppShell } from '../../../components/AppShell.tsx'
import { ApiError } from '../../../api/client.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'
import { createComplaintAttachmentUploadUrl, fileComplaint, findComplaintByBooking, sendComplaintMessage, sendComplaintProposal, uploadComplaintAttachment } from '../../../api/complaint.ts'
import type { ComplaintOutcome, ComplaintReason, ComplaintSummary } from '../../../api/complaint.ts'
import { bankNameByBin, COMMON_BANKS, getBankAccountsForRefund, linkBankAccountForRefund } from '../../../api/payment.ts'
import type { BankAccountSummary } from '../../../api/payment.ts'
import { getTask, getTaskApplicants } from '../../../api/tasks.ts'
import type { TaskApplicationResponse, TaskResponse } from '../../../api/tasks.ts'
import { formatVnd } from '../../../features/chat/chatFormat.ts'
import { COMPLAINT_OUTCOME_LABEL, COMPLAINT_REASON_LABEL, formatDateInputToVn, splitRefundShare } from '../../../features/complaint/complaintFormat.ts'
import { ComplaintStepIndicator } from '../../../features/complaint/components/ComplaintStepIndicator.tsx'
import { EvidenceUploader } from '../../../features/complaint/components/EvidenceUploader.tsx'
import type { EvidenceFile } from '../../../features/complaint/components/EvidenceUploader.tsx'
import { ReworkItemRow } from '../../../features/complaint/components/ReworkItemRow.tsx'

const REASONS: ComplaintReason[] = ['QUALITY_NOT_MET', 'INCOMPLETE_SCOPE', 'PROPERTY_DAMAGE', 'OTHER']
const OUTCOMES: ComplaintOutcome[] = ['PARTIAL_REFUND', 'FULL_REFUND', 'REDO_NO_REFUND']
const COMPLAINT_WINDOW_HOURS = 72
const PERCENT_QUICK_PICKS = [25, 50, 75, 100]

function hoursLeft(bookingCompletedAt: string | null): number | null {
  if (!bookingCompletedAt) return null
  const deadline = new Date(bookingCompletedAt).getTime() + COMPLAINT_WINDOW_HOURS * 60 * 60 * 1000
  return (deadline - Date.now()) / (60 * 60 * 1000)
}

/**
 * Man "Gửi khiếu nại" (screen 02, /viec-cua-toi/:taskId/khieu-nai/moi) - chi Poster, chi khi
 * booking cua winner da COMPLETED va con trong cua so 72h (xem hoursLeft()). Thu tu gui: 1)
 * fileComplaint() tao ban ghi chinh, 2) neu co chung cu thi xin upload-url + PUT S3 tung tep, 3)
 * gui 1 message dau tien kem attachmentFileUrls vao thread (Complaint entity khong tu luu file -
 * xem Javadoc ComplaintFacade.sendMessage() backend).
 */
export function KhieuNaiMoiPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const navigate = useNavigate()
  const pushToast = useToastStore((state) => state.pushToast)
  const [task, setTask] = useState<TaskResponse | null>(null)
  const [winner, setWinner] = useState<TaskApplicationResponse | null>(null)
  const [loadError, setLoadError] = useState('')
  const [existingComplaint, setExistingComplaint] = useState<ComplaintSummary | null>(null)

  const [banks, setBanks] = useState<BankAccountSummary[] | null>(null)
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null)
  const [addingBank, setAddingBank] = useState(false)
  const [fBin, setFBin] = useState(COMMON_BANKS[0].bin)
  const [fAcc, setFAcc] = useState('')
  const [fHolder, setFHolder] = useState('')
  const [bankErr, setBankErr] = useState<string | null>(null)
  const [linkingBank, setLinkingBank] = useState(false)

  const [reason, setReason] = useState<ComplaintReason>('QUALITY_NOT_MET')
  const [description, setDescription] = useState('')
  const [outcome, setOutcome] = useState<ComplaintOutcome>('PARTIAL_REFUND')
  const [amountText, setAmountText] = useState('')
  // Them 2026-11-10 (phan hoi nguoi dung) - khi chon "Lam lai, khong hoan tien" thi nhap san
  // todo-list hang muc + ngay lam ngay o man tao khieu nai, thay vi phai mo thread khieu nai roi
  // tu bam "De xuat giai quyet" (dialog o KhieuNaiDetailPage.tsx) sau do moi nhap.
  const [reworkItems, setReworkItems] = useState<string[]>([])
  const [reworkItemDraft, setReworkItemDraft] = useState('')
  const [reworkDate, setReworkDate] = useState('')
  const [files, setFiles] = useState<EvidenceFile[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!taskId) return
    Promise.all([getTask(taskId), getTaskApplicants(taskId)])
      .then(([t, applicants]) => {
        setTask(t)
        setWinner(applicants.find((a) => a.hasBooking) ?? null)
      })
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông tin công việc.'))
    getBankAccountsForRefund().then((response) => {
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua lien ket tai khoan nao).
      const list = response ?? []
      setBanks(list)
      const verified = list.find((b) => b.status === 'VERIFIED')
      if (verified) setSelectedBankId(verified.id)
    }).catch(() => setBanks([]))
  }, [taskId])

  // Vao thang bang URL (bo qua nut da an o TaskDetailPage) van phai chan lai o day - booking
  // da tung co khieu nai (bat ke trang thai, xem existsByBookingId() backend) thi khong mo
  // lai duoc nua, tranh dien het form moi bi CPL_ALREADY_EXISTS (yeu cau nguoi dung 2026-11-07).
  useEffect(() => {
    if (!winner?.bookingId) { setExistingComplaint(null); return }
    findComplaintByBooking(winner.bookingId).then(setExistingComplaint).catch(() => setExistingComplaint(null))
  }, [winner?.bookingId])

  const agreedAmount = winner?.agreedPriceAmount ?? task?.budgetAmount ?? 0
  const remainingHours = winner ? hoursLeft(winner.bookingCompletedAt) : null
  const windowExpired = remainingHours != null && remainingHours <= 0
  const canFile = winner?.bookingId != null && winner.bookingStatus === 'COMPLETED' && !windowExpired && existingComplaint == null

  const handleLinkBank = () => {
    const acc = fAcc.replace(/\D/g, '')
    if (acc.length < 6 || !fHolder.trim()) {
      setBankErr('Nhập đủ số tài khoản và tên chủ tài khoản.')
      return
    }
    setLinkingBank(true)
    linkBankAccountForRefund(fBin, acc, fHolder.trim())
      .then((bank) => {
        setBanks((prev) => [...(prev ?? []), bank])
        setSelectedBankId(bank.id)
        setAddingBank(false)
        setFAcc('')
        setFHolder('')
        setBankErr(null)
      })
      .catch((error) => {
        if (error instanceof ApiError && error.code === 'PAY-400-BANK_ACCOUNT_NAME_MISMATCH') {
          setBankErr('Tên chủ tài khoản không khớp với tên trên hồ sơ của bạn.')
        } else if (error instanceof ApiError && error.code === 'PAY-409-BANK_ACCOUNT_ALREADY_LINKED') {
          setBankErr('Tài khoản ngân hàng này đã được liên kết trước đó.')
        } else {
          setBankErr(error instanceof ApiError ? error.message : 'Liên kết thất bại, thử lại sau.')
        }
      })
      .finally(() => setLinkingBank(false))
  }

  const handleSubmit = () => {
    if (!winner?.bookingId) return
    if (!description.trim()) { setFormError('Vui lòng mô tả vấn đề bạn gặp phải.'); return }
    if (!selectedBankId) { setFormError('Vui lòng chọn hoặc liên kết tài khoản nhận hoàn tiền.'); return }
    if (files.length === 0) { setFormError('Vui lòng đính kèm ít nhất 1 ảnh hoặc video làm bằng chứng.'); return }
    let requestedAmount: number | null = null
    if (outcome === 'FULL_REFUND') requestedAmount = agreedAmount
    if (outcome === 'PARTIAL_REFUND') {
      const amt = Number(amountText.replace(/\D/g, ''))
      if (!amt || amt <= 0 || amt > agreedAmount) { setFormError(`Nhập số tiền muốn hoàn, tối đa ${formatVnd(agreedAmount)}.`); return }
      requestedAmount = amt
    }
    if (outcome === 'REDO_NO_REFUND' && reworkItems.length === 0) { setFormError('Nhập ít nhất 1 hạng mục cần làm lại.'); return }
    setFormError(null)
    setSubmitting(true)

    fileComplaint({
      bookingId: winner.bookingId,
      reason,
      description: description.trim(),
      requestedOutcome: outcome,
      requestedAmount,
      refundBankAccountId: selectedBankId,
    })
      .then(async (complaint) => {
        // Khieu nai da duoc tao o day - cac buoc sau (upload file, gui tin nhan mo ta, gui de
        // xuat) chi la tien ich kem theo, khong duoc de loi cua chung lam hien "gui that bai"
        // (nguoi dung se bam gui lai va dung CPL_ALREADY_EXISTS vi ban ghi da ton tai). Tach rieng
        // vong lap upload khoi buoc gui message: 1 tep loi (vd S3 loi tam thoi) khong duoc keo theo
        // mat luon ca mo ta (truoc day ca 2 buoc chung 1 try, loi upload lam sendComplaintMessage
        // KHONG BAO GIO duoc goi - dan den khieu nai co 0 tin nhan va 0 bang chung du nguoi dung
        // da dinh kem).
        const urls: string[] = []
        for (const item of files) {
          try {
            const { uploadUrl, objectKey } = await createComplaintAttachmentUploadUrl(complaint.id, item.file.type, item.kind)
            await uploadComplaintAttachment(uploadUrl, item.file)
            urls.push(objectKey)
          } catch (error) {
            pushToast('danger', error instanceof ApiError ? error.message : `Tải lên "${item.file.name}" thất bại, tệp này sẽ không được đính kèm.`)
          }
        }
        try {
          await sendComplaintMessage(complaint.id, description.trim(), urls)
          if (requestedAmount != null) {
            await sendComplaintProposal(complaint.id, requestedAmount)
          } else if (outcome === 'REDO_NO_REFUND') {
            const note = reworkDate ? `Ngày làm: ${formatDateInputToVn(reworkDate)}` : ''
            await sendComplaintProposal(complaint.id, 0, note || undefined, true, reworkItems)
          }
        } catch (error) {
          pushToast('danger', error instanceof ApiError ? error.message : 'Đã gửi khiếu nại nhưng một vài bước sau (mô tả/đề xuất) chưa hoàn tất, bạn có thể gửi lại trong thread.')
        }
        navigate(`/khieu-nai/${complaint.id}`)
      })
      .catch((error) => {
        setFormError(error instanceof ApiError ? error.message : 'Gửi khiếu nại thất bại, thử lại sau.')
      })
      .finally(() => setSubmitting(false))
  }

  if (loadError) {
    return (
      <AppShell navValue="jobs" title="Gửi khiếu nại">
        <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>
      </AppShell>
    )
  }

  if (task && winner && !canFile) {
    return (
      <AppShell navValue="jobs" title="Gửi khiếu nại">
        <Alert tone="warning" title="Không thể gửi khiếu nại">
          {existingComplaint
            ? 'Công việc này đã có khiếu nại trước đó, không thể mở thêm khiếu nại mới.'
            : windowExpired
              ? 'Đã quá 72 giờ kể từ khi công việc được xác nhận hoàn tất, bạn không thể gửi khiếu nại cho việc này nữa.'
              : 'Công việc này chưa hoàn tất hoặc chưa có người nhận, chưa thể gửi khiếu nại.'}
        </Alert>
        {existingComplaint && (
          <Button variant="secondary" icon="gavel" style={{ marginTop: 'var(--sp-4)' }} onClick={() => navigate(`/khieu-nai/${existingComplaint.id}`)}>
            Xem khiếu nại đã gửi
          </Button>
        )}
      </AppShell>
    )
  }

  return (
    <AppShell navValue="jobs" title="Gửi khiếu nại" subtitle={task?.title ?? undefined}>
      <Card padding="var(--sp-5)">
        <ComplaintStepIndicator current={0} />
      </Card>
      {formError && <Alert tone="danger" title="Không thể gửi">{formError}</Alert>}
      {remainingHours != null && remainingHours > 0 && (
        <Alert tone="info" title={`Còn khoảng ${Math.max(1, Math.floor(remainingHours))} giờ để gửi khiếu nại`}>
          Cửa sổ khiếu nại là 72 giờ kể từ khi công việc được xác nhận hoàn tất.
        </Alert>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-6)', alignItems: 'flex-start' }}>
        <div className="flex flex-col gap-4" style={{ flex: '1 1 560px', minWidth: 0 }}>
          <Card padding="var(--sp-5)">
            <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-4)' }}>Vấn đề là gì?</h2>
            <div className="flex flex-col gap-3">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 'var(--sp-3)' }}>
                {REASONS.map((r) => (
                  <div key={r} style={{ border: `var(--bw) solid ${reason === r ? 'var(--brand)' : 'var(--border)'}`, borderRadius: 'var(--r-md)', padding: 'var(--sp-3) var(--sp-4)' }}>
                    <Radio name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} label={COMPLAINT_REASON_LABEL[r]} />
                  </div>
                ))}
              </div>
              <Field label="Mô tả chi tiết" required>
                <Textarea
                  rows={4}
                  placeholder="Mô tả cụ thể vấn đề, thời điểm phát hiện..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>
            </div>
          </Card>

          <Card padding="var(--sp-5)">
            <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-4)' }}>Bạn muốn giải quyết thế nào?</h2>
            <div className="flex flex-col gap-4">
              <div className="flex gap-2 flex-wrap" role="group">
                {OUTCOMES.map((o) => (
                  <button
                    className="tc-press"
                    key={o}
                    type="button"
                    onClick={() => setOutcome(o)}
                    style={{
                      borderRadius: 'var(--r-pill)',
                      border: `var(--bw) solid ${outcome === o ? 'var(--brand)' : 'var(--border)'}`,
                      background: outcome === o ? 'var(--brand-tint)' : 'var(--surface-card)',
                      color: outcome === o ? 'var(--brand-strong)' : 'var(--text-body)',
                      fontWeight: outcome === o ? 'var(--fw-bold)' : 'var(--fw-medium)',
                      padding: 'var(--sp-2) var(--sp-4)',
                      fontSize: 'var(--fs-sm)',
                      cursor: 'pointer',
                    }}
                  >
                    {COMPLAINT_OUTCOME_LABEL[o]}
                  </button>
                ))}
              </div>

              {outcome === 'PARTIAL_REFUND' && (
                <Card tone="sunken" padding="var(--sp-4)">
                  <div className="tc-label" style={{ marginBottom: 'var(--sp-3)' }}>Số tiền đề xuất hoàn</div>
                  <div className="flex gap-2 flex-wrap items-center" style={{ marginBottom: 'var(--sp-2)' }}>
                    {PERCENT_QUICK_PICKS.map((pct) => {
                      const amt = Math.round((agreedAmount * pct) / 100)
                      const picked = Number(amountText.replace(/\D/g, '')) === amt && amountText !== ''
                      return (
                        <button
                          className="tc-press"
                          key={pct}
                          type="button"
                          onClick={() => setAmountText(String(amt))}
                          style={{
                            borderRadius: 'var(--r-pill)',
                            border: `var(--bw) solid ${picked ? 'var(--brand)' : 'var(--border)'}`,
                            background: picked ? 'var(--brand)' : 'var(--surface-card)',
                            color: picked ? 'var(--text-on-brand)' : 'var(--text-body)',
                            fontWeight: 'var(--fw-bold)',
                            padding: 'var(--sp-2) var(--sp-3)',
                            fontSize: 'var(--fs-sm)',
                            cursor: 'pointer',
                          }}
                        >
                          {pct}%
                        </button>
                      )
                    })}
                    <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>hoặc</span>
                    <div style={{ width: 160 }}>
                      <Input icon="banknote" numeric placeholder="0" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
                    </div>
                  </div>
                  <p style={{ margin: '0 0 var(--sp-2)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Tối đa {formatVnd(agreedAmount)}</p>
                  {(() => {
                    const amt = Number(amountText.replace(/\D/g, ''))
                    if (!amt || amt <= 0) return null
                    const pct = Math.round((amt / agreedAmount) * 100)
                    const { taskerShare: taskerPay, platformShare } = splitRefundShare(amt, winner?.paymentMethod ?? null)
                    return (
                      <p style={{ margin: 'var(--sp-3) 0 0', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                        Bằng {pct}% số tiền bạn đã trả {formatVnd(agreedAmount)}. Nếu được chấp nhận: {winner?.taskerName ?? 'Tasker'} trả {formatVnd(taskerPay)}, TaskConnect hoàn {formatVnd(platformShare)} phí.
                      </p>
                    )
                  })()}
                </Card>
              )}
              {outcome === 'FULL_REFUND' && (
                <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                  Bạn sẽ yêu cầu hoàn toàn bộ {formatVnd(agreedAmount)}.
                </p>
              )}
              {outcome === 'REDO_NO_REFUND' && (
                <Card tone="sunken" padding="var(--sp-4)">
                  <p style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>
                    Không yêu cầu hoàn tiền — liệt kê hạng mục cần làm lại ở ô bên dưới, mỗi hạng mục 1 dòng.
                  </p>
                  <Field label="Hạng mục cần làm lại" required>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Nhập hạng mục rồi bấm +"
                        value={reworkItemDraft}
                        onChange={(e) => setReworkItemDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && reworkItemDraft.trim()) {
                            e.preventDefault()
                            setReworkItems((prev) => [...prev, reworkItemDraft.trim()])
                            setReworkItemDraft('')
                          }
                        }}
                        disabled={submitting}
                        style={{ flex: 1 }}
                      />
                      <IconButton
                        icon="plus"
                        label="Thêm hạng mục"
                        title="Thêm hạng mục"
                        disabled={submitting || !reworkItemDraft.trim()}
                        onClick={() => {
                          setReworkItems((prev) => [...prev, reworkItemDraft.trim()])
                          setReworkItemDraft('')
                        }}
                      />
                    </div>
                    {reworkItems.length > 0 && (
                      <div className="flex flex-col gap-2" style={{ marginTop: 'var(--sp-3)' }}>
                        {reworkItems.map((item, i) => (
                          <ReworkItemRow
                            key={i}
                            index={i}
                            label={item}
                            disabled={submitting}
                            onRemove={() => setReworkItems((prev) => prev.filter((_, idx) => idx !== i))}
                          />
                        ))}
                      </div>
                    )}
                  </Field>
                  <Field label="Ngày làm" required={false}>
                    <Input type="date" value={reworkDate} onChange={(e) => setReworkDate(e.target.value)} disabled={submitting} />
                  </Field>
                </Card>
              )}
            </div>
          </Card>

          <Card padding="var(--sp-5)">
            <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-4)' }}>
              Bằng chứng <span style={{ color: 'var(--danger)' }}>*</span>
            </h2>
            <EvidenceUploader files={files} onChange={setFiles} disabled={submitting} />
          </Card>

          <Card padding="var(--sp-5)">
            <h2 style={{ fontSize: 'var(--fs-h3)', marginBottom: 'var(--sp-2)' }}>Tài khoản nhận tiền hoàn</h2>
            <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              Nếu khiếu nại được chấp nhận, TaskConnect chuyển khoản hoàn về tài khoản này.
            </p>
            <div className="flex flex-col gap-3">
              {banks?.map((b) => (
                <div
                  key={b.id}
                  onClick={() => setSelectedBankId(b.id)}
                  style={{ cursor: 'pointer', border: `var(--bw) solid ${selectedBankId === b.id ? 'var(--brand)' : 'var(--border)'}`, borderRadius: 'var(--r-md)', padding: 'var(--sp-3) var(--sp-4)' }}
                >
                  <Radio
                    name="bank"
                    checked={selectedBankId === b.id}
                    onChange={() => setSelectedBankId(b.id)}
                    label={`${bankNameByBin(b.bankBin)} ${b.maskedAccountNumber}`}
                    description={b.accountHolderName}
                  />
                </div>
              ))}
              {!addingBank && (
                <Button variant="secondary" icon="landmark" onClick={() => setAddingBank(true)}>
                  {banks && banks.length > 0 ? 'Dùng tài khoản khác' : 'Liên kết tài khoản nhận hoàn tiền'}
                </Button>
              )}
              {addingBank && (
                <div className="flex flex-col gap-3" style={{ border: 'var(--bw-hair) solid var(--border-subtle)', borderRadius: 'var(--r-md)', padding: 'var(--sp-4)' }}>
                  <Field label="Ngân hàng" required>
                    <Select options={COMMON_BANKS.map((b) => ({ value: b.bin, label: b.name }))} value={fBin} onChange={(e) => setFBin(e.target.value)} />
                  </Field>
                  <Field label="Số tài khoản" required>
                    <Input icon="hash" value={fAcc} onChange={(e) => setFAcc(e.target.value)} />
                  </Field>
                  <Field label="Tên chủ tài khoản" required error={bankErr ?? undefined}>
                    <Input icon="user-round" value={fHolder} onChange={(e) => setFHolder(e.target.value)} />
                  </Field>
                  <div className="flex gap-3 justify-end">
                    <Button variant="secondary" onClick={() => setAddingBank(false)}>Hủy</Button>
                    <Button icon="link" disabled={linkingBank} onClick={handleLinkBank}>Liên kết</Button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-5" style={{ flex: '0 1 360px', minWidth: 280, position: 'sticky', top: 'var(--sp-5)' }}>
          <Card padding="var(--sp-5)">
            <div className="flex flex-col gap-2">
              <div className="tc-label">Sau khi gửi</div>
              <div className="flex gap-2 items-start">
                <Icon name="messages-square" size={16} style={{ color: 'var(--text-muted)', marginTop: 2 }} />
                <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>Bạn và Tasker có 48 giờ để thương lượng trực tiếp trong khung chat của khiếu nại.</span>
              </div>
              <div className="flex gap-2 items-start">
                <Icon name="gavel" size={16} style={{ color: 'var(--text-muted)', marginTop: 2 }} />
                <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)' }}>Nếu không thống nhất được, Admin sẽ phân xử trong 24 giờ.</span>
              </div>
            </div>
          </Card>
          <Button size="lg" block disabled={submitting} onClick={handleSubmit}>
            {submitting ? 'Đang gửi…' : 'Gửi khiếu nại'}
          </Button>
        </div>
      </div>
    </AppShell>
  )
}

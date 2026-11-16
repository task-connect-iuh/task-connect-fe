import { useState } from 'react'
import type { CSSProperties, Dispatch, SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { Icon } from '@ds/components/core/Icon'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Field } from '@ds/components/forms/Field'
import { Select } from '../../components/Select.tsx'
import { TimeSelect } from '../../components/TimeSelect.tsx'
import { addAvailabilitySlot, deleteAvailabilitySlot, updateAvailabilitySlot, updateMyProfile } from '../../api/users.ts'
import type { AvailabilityMode, AvailabilitySlotResponse, ProfileResponse, ServiceCategoryResponse, TaskerSkillResponse } from '../../api/users.ts'
import { ApiError } from '../../api/client.ts'
import { useToastStore } from '../../stores/useToastStore.ts'
import { DAY_LABELS, DAY_OPTIONS, DAY_SHORT_LABELS } from '../../utils/dayOfWeek.ts'

// Muc chon san cho "Ban kinh lam viec uu tien" - khop @Min(1)/@Max(50) cua UpdateProfileRequest.preferredRadiusKm.
const RADIUS_OPTIONS = [3, 5, 10, 15, 20, 30, 50].map((km) => ({ value: String(km), label: `${km} km` }))

/** Hai khoang [aStart,aEnd) va [bStart,bEnd) ("HH:MM" zero-pad, so sanh theo tu dien) co chong lan hay khong. */
function timeRangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart < bEnd && bStart < aEnd
}

/** Sap xep khung gio theo thu roi gio bat dau. */
function sortSlots(list: AvailabilitySlotResponse[]) {
  return [...list].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
}

interface TaskerCapabilityCardProps {
  profile: ProfileResponse
  onProfileUpdated: (profile: ProfileResponse) => void
  categories: ServiceCategoryResponse[]
  skills: TaskerSkillResponse[]
  skillsLoading: boolean
  skillsError: string
  slots: AvailabilitySlotResponse[]
  setSlots: Dispatch<SetStateAction<AvailabilitySlotResponse[]>>
  slotsLoading: boolean
  highlightStyle: (id: string) => CSSProperties | undefined
}

/**
 * The "Nang luc & lich lam viec" cua Tasker tren trang Ho so - chuyen nguyen tu ProfilePage.tsx cu (2026-11-09 tach
 * file): tom tat ky nang da xac minh (sua that su o /ho-so-nang-luc), ban kinh uu tien (luu ngay), che do lich lam
 * viec FLEXIBLE/CUSTOM va CRUD khung gio ranh. Khu vuc hoat dong chi doc - sua o Cai dat -> Thong tin ca nhan.
 */
export function TaskerCapabilityCard({
  profile, onProfileUpdated, categories, skills, skillsLoading, skillsError, slots, setSlots, slotsLoading, highlightStyle,
}: TaskerCapabilityCardProps) {
  const navigate = useNavigate()
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]))
  const verifiedSkills = skills.filter((skill) => skill.verificationStatus === 'VERIFIED')
  const availabilityMode: AvailabilityMode | '' = profile.availabilityMode ?? ''

  const [radiusBusy, setRadiusBusy] = useState(false)
  const [radiusError, setRadiusError] = useState('')
  const [modeBusy, setModeBusy] = useState(false)
  const [modeError, setModeError] = useState('')

  const [selectedDays, setSelectedDays] = useState<Set<number>>(new Set([1]))
  const [slotStart, setSlotStart] = useState('08:00')
  const [slotEnd, setSlotEnd] = useState('12:00')
  const [slotError, setSlotError] = useState('')
  const [slotBusy, setSlotBusy] = useState(false)
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null)
  const [editDay, setEditDay] = useState('1')
  const [editStart, setEditStart] = useState('08:00')
  const [editEnd, setEditEnd] = useState('12:00')

  /** Doi ban kinh - luu ngay (PATCH mot phan). "Chua dat" khong goi API (BE coi null la khong doi). */
  const handleRadiusChange = async (value: string) => {
    if (!value) return
    setRadiusError('')
    setRadiusBusy(true)
    try {
      onProfileUpdated(await updateMyProfile({ preferredRadiusKm: Number(value) }))
      useToastStore.getState().pushToast('success', 'Đã lưu bán kính làm việc ưu tiên.')
    } catch (error) {
      setRadiusError(error instanceof ApiError ? error.message : 'Không lưu được bán kính làm việc.')
    } finally {
      setRadiusBusy(false)
    }
  }

  /** Doi che do lich - luu ngay; khung gio da khai giu nguyen khi chuyen sang FLEXIBLE (chi an phan CRUD). */
  const handleModeChange = async (mode: AvailabilityMode) => {
    if (mode === availabilityMode) return
    setModeError('')
    setModeBusy(true)
    try {
      onProfileUpdated(await updateMyProfile({ availabilityMode: mode }))
      useToastStore.getState().pushToast('success', mode === 'FLEXIBLE' ? 'Đã bật giờ linh hoạt.' : 'Đã chuyển sang tự chọn khung giờ.')
    } catch (error) {
      setModeError(error instanceof ApiError ? error.message : 'Không lưu được lịch làm việc.')
    } finally {
      setModeBusy(false)
    }
  }

  const toggleSlotDay = (day: number) => {
    setSelectedDays((prev) => {
      const next = new Set(prev)
      if (next.has(day)) next.delete(day)
      else next.add(day)
      return next
    })
  }

  /** Them khung gio cho moi ngay dang chon - allSettled de 1 ngay loi khong lam mat cac ngay da tao. */
  const handleAddSlot = async () => {
    setSlotError('')
    if (selectedDays.size === 0) {
      setSlotError('Chọn ít nhất một ngày.')
      return
    }
    if (slotEnd <= slotStart) {
      setSlotError('Giờ kết thúc phải sau giờ bắt đầu.')
      return
    }
    const days = Array.from(selectedDays)
    const overlapDay = days.find((day) => slots.some((slot) => slot.dayOfWeek === day
      && timeRangesOverlap(slotStart, slotEnd, slot.startTime.slice(0, 5), slot.endTime.slice(0, 5))))
    if (overlapDay != null) {
      setSlotError(`Khung giờ này trùng với một khung giờ đã khai báo trong ${DAY_LABELS[overlapDay]}.`)
      return
    }
    setSlotBusy(true)
    try {
      const results = await Promise.allSettled(days.map((day) => addAvailabilitySlot({ dayOfWeek: day, startTime: slotStart, endTime: slotEnd })))
      const created = results
        .filter((r): r is PromiseFulfilledResult<AvailabilitySlotResponse> => r.status === 'fulfilled')
        .map((r) => r.value)
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      if (created.length > 0) {
        setSlots((prev) => sortSlots([...prev, ...created]))
        useToastStore.getState().pushToast('success', created.length > 1 ? `Đã thêm khung giờ cho ${created.length} ngày.` : 'Đã thêm khung giờ.')
      }
      if (failed.length > 0) {
        const firstError = failed[0].reason
        setSlotError(firstError instanceof ApiError ? firstError.message : `Không thêm được khung giờ cho ${failed.length} ngày.`)
      }
    } finally {
      setSlotBusy(false)
    }
  }

  const handleDeleteSlot = async (slotId: string) => {
    setSlotBusy(true)
    try {
      await deleteAvailabilitySlot(slotId)
      setSlots((prev) => prev.filter((slot) => slot.id !== slotId))
      useToastStore.getState().pushToast('success', 'Đã xoá khung giờ.')
    } catch (error) {
      setSlotError(error instanceof ApiError ? error.message : 'Không xoá được khung giờ.')
    } finally {
      setSlotBusy(false)
    }
  }

  const startEditSlot = (slot: AvailabilitySlotResponse) => {
    setSlotError('')
    setEditingSlotId(slot.id)
    setEditDay(String(slot.dayOfWeek))
    setEditStart(slot.startTime.slice(0, 5))
    setEditEnd(slot.endTime.slice(0, 5))
  }

  const handleSaveEditSlot = async () => {
    if (!editingSlotId) return
    if (editEnd <= editStart) {
      setSlotError('Giờ kết thúc phải sau giờ bắt đầu.')
      return
    }
    const day = Number(editDay)
    const overlapping = slots.some((slot) => slot.id !== editingSlotId && slot.dayOfWeek === day
      && timeRangesOverlap(editStart, editEnd, slot.startTime.slice(0, 5), slot.endTime.slice(0, 5)))
    if (overlapping) {
      setSlotError('Khung giờ này trùng với một khung giờ đã khai báo trong cùng ngày.')
      return
    }
    setSlotBusy(true)
    try {
      const updated = await updateAvailabilitySlot(editingSlotId, { dayOfWeek: day, startTime: editStart, endTime: editEnd })
      setSlots((prev) => sortSlots(prev.map((slot) => (slot.id === updated.id ? updated : slot))))
      setEditingSlotId(null)
      useToastStore.getState().pushToast('success', 'Đã lưu khung giờ.')
    } catch (error) {
      setSlotError(error instanceof ApiError ? error.message : 'Không lưu được khung giờ.')
    } finally {
      setSlotBusy(false)
    }
  }

  return (
    <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3>Năng lực & lịch làm việc</h3>
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
            Hệ thống dùng phần này để ghép việc phù hợp và gợi ý bạn cho người đăng việc.
          </p>
        </div>
        <Button variant="secondary" size="sm" icon="award" onClick={() => navigate('/ho-so-nang-luc')}>Quản lý kỹ năng</Button>
      </div>

      <div id="profile-field-skills" className="flex flex-col gap-3" style={highlightStyle('profile-field-skills')}>
        <div className="tc-label">Kỹ năng đã xác minh</div>
        {skillsError && <Alert tone="danger" title="Không tải được kỹ năng">{skillsError}</Alert>}
        {!skillsLoading && !skillsError && verifiedSkills.length === 0 && (
          <div className="flex items-center gap-3 flex-wrap" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', border: 'var(--bw) dashed var(--border)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            <Icon name="award" size={18} />
            <span style={{ flex: 1 }}>Chưa có nhóm dịch vụ nào được xác minh — bạn chưa nhận được việc nào.</span>
            <Button size="sm" variant="secondary" onClick={() => navigate('/ho-so-nang-luc')}>Khai báo kỹ năng</Button>
          </div>
        )}
        {verifiedSkills.length > 0 && (
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {verifiedSkills.map((skill) => (
              <Card key={skill.categoryId} tone="sunken" padding="var(--sp-4)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                <div className="flex items-center justify-between gap-2">
                  <strong style={{ fontSize: 'var(--fs-sm)' }}>{categoryNameById.get(skill.categoryId) ?? skill.categoryId}</strong>
                  <Icon name="badge-check" size={16} style={{ color: 'var(--success)' }} />
                </div>
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{skill.yearsExperience} năm kinh nghiệm</span>
                {(skill.priceMin != null || skill.priceMax != null) && (
                  <span className="tc-num" style={{ fontSize: 'var(--fs-sm)' }}>
                    {skill.priceMin != null ? `${skill.priceMin.toLocaleString('vi-VN')}₫` : '—'} – {skill.priceMax != null ? `${skill.priceMax.toLocaleString('vi-VN')}₫` : '—'}
                  </span>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>

      <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)' }} />

      <div className="flex gap-4 flex-wrap items-start">
        <div style={{ flex: '1 1 200px' }}>
          <Field id="profile-field-radius" label="Bán kính làm việc ưu tiên" hint="Phạm vi bạn muốn nhận việc quanh địa chỉ." error={radiusError} style={highlightStyle('profile-field-radius')}>
            <Select
              value={profile.preferredRadiusKm != null ? String(profile.preferredRadiusKm) : ''}
              onChange={(e) => void handleRadiusChange(e.target.value)}
              disabled={radiusBusy}
              error={!!radiusError}
              options={[{ value: '', label: 'Chưa đặt' }, ...RADIUS_OPTIONS]}
            />
          </Field>
        </div>
        <div style={{ flex: '1 1 240px', padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)', border: 'var(--bw) solid var(--border-subtle)', display: 'flex', gap: 'var(--sp-3)', alignItems: 'flex-start' }}>
          <Icon name="map-pin" size={18} style={{ flex: '0 0 auto', marginTop: 2 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="tc-label" style={{ marginBottom: 2 }}>Khu vực hoạt động</div>
            <strong style={{ fontSize: 'var(--fs-body)' }}>{profile.operatingArea || 'Chưa khai báo'}</strong>
            <div style={{ marginTop: 'var(--sp-2)' }}>
              <Button size="sm" variant="ghost" icon="pencil" onClick={() => navigate('/cai-dat', { state: { focusField: 'settings-field-address' } })}>Sửa ở Cài đặt</Button>
            </div>
          </div>
        </div>
      </div>

      <div style={{ borderTop: 'var(--bw-hair) solid var(--border-subtle)' }} />

      <Field id="profile-field-schedule" label="Lịch làm việc" hint="Giờ linh hoạt: nhận việc bất cứ lúc nào, không cần khai khung giờ cụ thể." style={highlightStyle('profile-field-schedule')}>
        <div className="flex gap-2 flex-wrap">
          <Chip selected={availabilityMode === 'FLEXIBLE'} onClick={() => !modeBusy && void handleModeChange('FLEXIBLE')}>Giờ linh hoạt</Chip>
          <Chip selected={availabilityMode !== 'FLEXIBLE'} onClick={() => !modeBusy && void handleModeChange('CUSTOM')}>Tự chọn khung giờ</Chip>
        </div>
      </Field>
      {modeError && <Alert tone="danger" title="Không thực hiện được">{modeError}</Alert>}

      {availabilityMode === 'FLEXIBLE'
        ? (
            <Alert tone="info" icon="calendar-clock" title="Đang bật giờ linh hoạt">
              Bạn có thể nhận việc bất cứ lúc nào. Chuyển sang &quot;Tự chọn khung giờ&quot; để khai báo lịch rảnh.
            </Alert>
          )
        : (
            <>
              {slotError && <Alert tone="danger" title="Không thực hiện được">{slotError}</Alert>}
              {!slotsLoading && slots.length === 0
                ? <EmptyState icon="calendar-clock" title="Chưa khai báo khung giờ nào">Thêm khung giờ rảnh để người đăng việc biết khi nào bạn nhận việc.</EmptyState>
                : (
                    <div className="flex flex-col">
                      {slots.map((slot) => (
                        <div key={slot.id} className="flex items-center gap-3 py-2 flex-wrap" style={{ borderBottom: 'var(--bw-hair) solid var(--border-subtle)' }}>
                          {editingSlotId === slot.id
                            ? (
                                <>
                                  <Select style={{ width: 140 }} value={editDay} onChange={(e) => setEditDay(e.target.value)} disabled={slotBusy} options={DAY_OPTIONS} />
                                  <TimeSelect value={editStart} onChange={setEditStart} disabled={slotBusy} />
                                  <span style={{ color: 'var(--text-muted)' }}>–</span>
                                  <TimeSelect value={editEnd} onChange={setEditEnd} disabled={slotBusy} />
                                  <Button size="sm" icon="check" disabled={slotBusy} onClick={() => void handleSaveEditSlot()}>Lưu</Button>
                                  <Button variant="ghost" size="sm" onClick={() => setEditingSlotId(null)} disabled={slotBusy}>Huỷ</Button>
                                </>
                              )
                            : (
                                <>
                                  <Badge tone="brand">{DAY_LABELS[slot.dayOfWeek]}</Badge>
                                  <span className="tc-num flex-1">{slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)}</span>
                                  <Button variant="ghost" size="sm" icon="pencil" disabled={slotBusy} onClick={() => startEditSlot(slot)}>Sửa</Button>
                                  <Button variant="ghost" size="sm" icon="trash-2" disabled={slotBusy} onClick={() => void handleDeleteSlot(slot.id)}>Xoá</Button>
                                </>
                              )}
                        </div>
                      ))}
                    </div>
                  )}

              <div className="flex flex-col gap-3" style={{ padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)', border: 'var(--bw) solid var(--border-subtle)' }}>
                <div className="tc-label">Thêm khung giờ</div>
                <Field label="Ngày" hint="Chọn một hoặc nhiều ngày cùng lúc, vd Thứ 2 đến Thứ 6">
                  <div className="flex gap-2 flex-wrap">
                    {DAY_OPTIONS.map(({ value }) => {
                      const day = Number(value)
                      return (
                        <Chip key={day} selected={selectedDays.has(day)} onClick={() => !slotBusy && toggleSlotDay(day)}>
                          {DAY_SHORT_LABELS[day]}
                        </Chip>
                      )
                    })}
                  </div>
                </Field>
                <div className="flex gap-3 items-end flex-wrap">
                  <Field label="Bắt đầu"><TimeSelect value={slotStart} onChange={setSlotStart} disabled={slotBusy} /></Field>
                  <Field label="Kết thúc"><TimeSelect value={slotEnd} onChange={setSlotEnd} disabled={slotBusy} /></Field>
                  <Button variant="secondary" icon="plus" disabled={slotBusy} onClick={() => void handleAddSlot()}>Thêm khung giờ</Button>
                </div>
              </div>
            </>
          )}
    </Card>
  )
}

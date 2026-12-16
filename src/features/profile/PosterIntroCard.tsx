import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Card } from '@ds/components/core/Card'
import { Chip } from '@ds/components/core/Chip'
import { Icon } from '@ds/components/core/Icon'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { Select } from '../../components/Select.tsx'
import { updateMyProfile } from '../../api/users.ts'
import type { LocationType, ProfileResponse, ServiceCategoryResponse } from '../../api/users.ts'
import { ApiError } from '../../api/client.ts'
import { LOCATION_TYPE_OPTIONS } from '../../utils/locationType.ts'

interface PosterIntroCardProps {
  profile: ProfileResponse
  onProfileUpdated: (profile: ProfileResponse) => void
  categories: ServiceCategoryResponse[]
  highlightStyle: (id: string) => CSSProperties | undefined
}

/**
 * The "Gioi thieu ngan" cua Poster tren trang Ho so (tach tu ProfilePage.tsx cu, 2026-11-09): nhom viec thuong thue
 * (jobCategoryIds), loai dia diem, luu y khi toi nha - tu luu ngay khi doi (o luu y: debounce 800ms), khong toast khi
 * thanh cong de khong gay phien. Khu vuc cong khai chi doc, lay tu dia chi o Cai dat.
 */
export function PosterIntroCard({ profile, onProfileUpdated, categories, highlightStyle }: PosterIntroCardProps) {
  const navigate = useNavigate()
  const [jobCategoryIds, setJobCategoryIds] = useState<Set<string>>(new Set(profile.jobCategoryIds))
  const [locationType, setLocationType] = useState<LocationType | ''>(profile.locationType ?? '')
  const [arrivalNotes, setArrivalNotes] = useState(profile.arrivalNotes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [addressInfoOpen, setAddressInfoOpen] = useState(false)
  const addressInfoRef = useRef<HTMLDivElement>(null)

  // Popover "Chi co mot dia chi": dong khi bam ra ngoai hoac nhan Esc.
  useEffect(() => {
    if (!addressInfoOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (addressInfoRef.current && !addressInfoRef.current.contains(e.target as Node)) setAddressInfoOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddressInfoOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [addressInfoOpen])

  /** Luu ca 3 truong; overrides vi setState bat dong bo. jobCategoryIds luon gui (ke ca []) = thay the toan bo. */
  const save = async (overrides?: { jobCategoryIds?: Set<string>, locationType?: LocationType | '', arrivalNotes?: string }) => {
    setError('')
    setBusy(true)
    try {
      const updated = await updateMyProfile({
        locationType: (overrides?.locationType ?? locationType) || undefined,
        arrivalNotes: (overrides?.arrivalNotes ?? arrivalNotes).trim() || undefined,
        jobCategoryIds: Array.from(overrides?.jobCategoryIds ?? jobCategoryIds),
      })
      onProfileUpdated(updated)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được hồ sơ. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const toggleCategory = (categoryId: string) => {
    const next = new Set(jobCategoryIds)
    if (next.has(categoryId)) next.delete(categoryId)
    else next.add(categoryId)
    setJobCategoryIds(next)
    void save({ jobCategoryIds: next })
  }

  // Tu luu "Luu y khi toi nha" 800ms sau khi ngung go, bo qua neu khong doi so voi ban da luu.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (arrivalNotes.trim() === (profile.arrivalNotes ?? '').trim()) return
      void save()
    }, 800)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivalNotes, profile.arrivalNotes])

  return (
    <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3>Giới thiệu ngắn</h3>
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
            Người nhận việc đọc phần này trước khi quyết định ứng tuyển. Tự lưu khi bạn thay đổi.
          </p>
        </div>
        {busy && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Đang lưu…</span>}
      </div>

      {error && <Alert tone="danger" title="Không lưu được hồ sơ">{error}</Alert>}

      <Field id="profile-field-job-categories" label="Bạn thường thuê việc gì" hint="Giúp người nhận việc biết họ sẽ làm gì ở nhà bạn." style={highlightStyle('profile-field-job-categories')}>
        <div className="flex gap-2 flex-wrap">
          {categories.map((category) => (
            <Chip key={category.id} selected={jobCategoryIds.has(category.id)} onClick={() => !busy && toggleCategory(category.id)}>
              {category.name}
            </Chip>
          ))}
        </div>
      </Field>

      <div className="flex gap-4 flex-wrap">
        <div style={{ flex: '1 1 220px' }}>
          <Field id="profile-field-location-type" label="Loại địa điểm" hint="Điền sẵn vào mục Nơi làm việc khi bạn đăng việc." style={highlightStyle('profile-field-location-type')}>
            <Select
              value={locationType}
              onChange={(e) => {
                const value = e.target.value as LocationType | ''
                setLocationType(value)
                void save({ locationType: value })
              }}
              disabled={busy}
              options={[{ value: '', label: 'Chưa chọn' }, ...LOCATION_TYPE_OPTIONS]}
            />
          </Field>
        </div>
        <div style={{ flex: '1 1 220px' }}>
          <Field label="Khu vực hiển thị công khai" hint="Lấy tự động từ địa chỉ trong Cài đặt.">
            <div ref={addressInfoRef} className="relative">
              <div className="flex items-center gap-3" style={{ minHeight: 48, padding: '0 var(--sp-2) 0 var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--bg-section)', border: 'var(--bw) solid var(--border-subtle)' }}>
                <Icon name="map-pin" size={16} style={{ flex: '0 0 auto' }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-sm)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{profile.operatingArea || 'Chưa khai báo'}</span>
                <button
                  type="button"
                  aria-label="Vì sao chỉ có một địa chỉ"
                  aria-expanded={addressInfoOpen}
                  aria-controls="poster-address-info"
                  onClick={() => setAddressInfoOpen((open) => !open)}
                  className="tc-press inline-flex items-center justify-center"
                  style={{ flex: '0 0 auto', width: 32, height: 32, borderRadius: 'var(--r-sm)', border: 'none', background: addressInfoOpen ? 'var(--surface-card)' : 'transparent', color: addressInfoOpen ? 'var(--text-body)' : 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <Icon name="info" size={16} />
                </button>
              </div>
              {addressInfoOpen && (
                <div
                  id="poster-address-info"
                  role="dialog"
                  aria-label="Chỉ có một địa chỉ"
                  style={{ position: 'absolute', top: '100%', right: 0, marginTop: 'var(--sp-2)', width: 'min(340px, calc(100vw - 48px))', padding: 'var(--sp-4)', borderRadius: 'var(--r-md)', background: 'var(--surface-card)', border: 'var(--bw) solid var(--border-subtle)', boxShadow: 'var(--shadow-overlay)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', zIndex: 20 }}
                >
                  <strong style={{ color: 'var(--text-body)' }}>Chỉ có một địa chỉ.</strong> Bạn nhập địa chỉ đầy đủ ở <em>Cài đặt → Thông tin cá nhân</em> (riêng tư, dùng khi đăng việc và xử lý khiếu nại). Hồ sơ này chỉ hiển thị lại khu vực cho người nhận việc.{' '}
                  <a
                    href="/cai-dat"
                    onClick={(e) => { e.preventDefault(); navigate('/cai-dat', { state: { focusField: 'settings-field-address' } }) }}
                    style={{ color: 'var(--text-link)', fontWeight: 'var(--fw-bold)' }}
                  >
                    Sửa địa chỉ ở Cài đặt
                  </a>
                </div>
              )}
            </div>
          </Field>
        </div>
      </div>

      <Field label="Lưu ý khi tới nhà bạn" hint="Điền sẵn khi đăng việc — ví dụ: có chó, gửi xe ở hầm B1, gọi trước 10 phút.">
        <Input value={arrivalNotes} maxLength={500} onChange={(e) => setArrivalNotes(e.target.value)} placeholder="Không bắt buộc" />
      </Field>
    </Card>
  )
}

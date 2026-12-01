import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Avatar } from '@ds/components/core/Avatar'
import { Badge } from '@ds/components/core/Badge'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { Field } from '@ds/components/forms/Field'
import { Input } from '@ds/components/forms/Input'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { AddressAutocomplete } from '../../components/AddressAutocomplete.tsx'
import { LocationPickerMap } from '../../components/LocationPickerMap.tsx'
import { PhoneChangeDialog } from '../../components/PhoneChangeDialog.tsx'
import { createAvatarUploadUrl, getMyProfile, updateMyProfile } from '../../api/users.ts'
import type { KycStatus, ProfileResponse } from '../../api/users.ts'
import type { SecuritySettingsResponse } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'
import { useAuthStore } from '../../stores/useAuthStore.ts'
import { useProfileStore } from '../../stores/useProfileStore.ts'
import { useToastStore } from '../../stores/useToastStore.ts'
import { reverseGeocode } from '../../utils/geocoding.ts'
import type { ResolvedAddress } from '../../utils/geocoding.ts'
import { uploadFileToPresignedUrl } from '../../utils/s3Upload.ts'

// Whitelist khop dung common/storage/ImageContentTypes.java (avatar dung chung whitelist nay).
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const KYC_LABEL: Record<KycStatus, string> = {
  NOT_SUBMITTED: 'Chưa xác thực',
  VERIFYING: 'Đang chờ duyệt',
  VERIFIED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã huỷ',
}

const HIGHLIGHT_STYLE: CSSProperties = {
  outline: '3px solid var(--warning)',
  outlineOffset: 'var(--sp-1)',
  borderRadius: 'var(--r-md)',
}

interface PersonalInfoTabProps {
  security: SecuritySettingsResponse | null
  /** Id Field can highlight ngay khi mo tab (vd tu trang Ho so bam "Cap nhat dia chi"). */
  focusField?: string | null
}

/**
 * Cai dat -> Thong tin ca nhan (2026-11-09): noi DUY NHAT sua anh dai dien, ho ten, so dien thoai, dia chi/khu vuc
 * hoat dong/toa do - chuyen nguyen logic tu form "Sua ho so" cu cua ProfilePage.tsx (trang Ho so gio chi con noi dung
 * cong khai: gioi thieu, nang luc, lich lam viec...). Form luon o che do sua (khong con buoc bam "Sua ho so"), nut
 * Luu chi bat khi co thay doi. GET /users/me nem USR-404-PROFILE_NOT_FOUND neu chua tung PATCH (lazy-create) - coi la
 * "chua co ho so", luc do anh dai dien cung chi luu kem lan bam Luu dau tien (PATCH rieng avatar se bi tu choi vi thieu
 * fullName/operatingArea bat buoc).
 */
export function PersonalInfoTab({ security, focusField }: PersonalInfoTabProps) {
  const navigate = useNavigate()
  const activeRole = useAuthStore((state) => state.activeRole)
  const isTasker = activeRole === 'tasker'

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isNewProfile, setIsNewProfile] = useState(false)
  const [lastProfile, setLastProfile] = useState<ProfileResponse | null>(null)

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [addressText, setAddressText] = useState('')
  const [operatingArea, setOperatingArea] = useState('')
  const [locationLat, setLocationLat] = useState('')
  const [locationLng, setLocationLng] = useState('')
  const [locationResetSignal, setLocationResetSignal] = useState(0)
  const [kycStatus, setKycStatus] = useState<KycStatus | null>(null)

  const [showPhoneDialog, setShowPhoneDialog] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string, operatingArea?: string, address?: string }>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState('')
  const [highlighted, setHighlighted] = useState<string | null>(focusField ?? null)

  /** Do du lieu ho so vao form + dong bo store dung chung (avatar/ten tren thanh tren). */
  const applyProfile = (profile: ProfileResponse) => {
    setFullName(profile.fullName ?? '')
    setPhone(profile.phone ?? '')
    setAvatarUrl(profile.avatarUrl)
    setAddressText(profile.addressText ?? '')
    setOperatingArea(profile.operatingArea ?? '')
    setLocationLat(profile.locationLat != null ? String(profile.locationLat) : '')
    setLocationLng(profile.locationLng != null ? String(profile.locationLng) : '')
    setKycStatus(profile.kycStatus)
    setLastProfile(profile)
    useProfileStore.getState().setProfile(profile)
  }

  useEffect(() => {
    let cancelled = false
    getMyProfile()
      .then((profile) => {
        if (cancelled) return
        // apiFetch() co the tra ve undefined (BE phan hoi 204/data rong) - truoc day goi thang
        // applyProfile(undefined) se throw ngay trong .then(), bi .catch() ben duoi bat nham
        // thanh "loi mang" chung chung (2026-12-01). Coi nhu chua co ho so, giong 404.
        if (!profile) { setIsNewProfile(true); return }
        applyProfile(profile)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.code === 'USR-404-PROFILE_NOT_FOUND') {
          setIsNewProfile(true)
        } else {
          setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông tin. Kiểm tra mạng rồi thử lại.')
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  // Cuon toi + highlight tam thoi truong duoc yeu cau tu trang khac, tu tat sau vai giay.
  useEffect(() => {
    if (!highlighted || loading) return
    document.getElementById(highlighted)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const timer = window.setTimeout(() => setHighlighted(null), 2500)
    return () => window.clearTimeout(timer)
  }, [highlighted, loading])

  const dirty = isNewProfile || !lastProfile
    || fullName.trim() !== (lastProfile.fullName ?? '')
    || addressText.trim() !== (lastProfile.addressText ?? '')
    || operatingArea.trim() !== (lastProfile.operatingArea ?? '')
    || locationLat !== (lastProfile.locationLat != null ? String(lastProfile.locationLat) : '')
    || locationLng !== (lastProfile.locationLng != null ? String(lastProfile.locationLng) : '')
    || avatarUrl !== lastProfile.avatarUrl

  /**
   * Chon anh dai dien: tai len S3 ngay. Ho so da ton tai thi luu luon avatarUrl (PATCH rieng) de nguoi dung khong
   * phai bam Luu them lan nua; ho so moi thi giu tam, luu cung lan bam Luu dau tien.
   */
  const handleAvatarSelect = async (file: File) => {
    setAvatarError('')
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setAvatarError('Chỉ nhận ảnh JPEG, PNG hoặc WEBP.')
      return
    }
    setAvatarUploading(true)
    try {
      const { uploadUrl, publicUrl } = await createAvatarUploadUrl(file.type)
      await uploadFileToPresignedUrl(uploadUrl, file)
      if (isNewProfile) {
        setAvatarUrl(publicUrl)
      } else {
        const updated = await updateMyProfile({ avatarUrl: publicUrl })
        applyProfile(updated)
        useToastStore.getState().pushToast('success', 'Đã đổi ảnh đại diện.')
      }
    } catch (error) {
      setAvatarError(error instanceof ApiError || error instanceof Error ? error.message : 'Tải ảnh lên thất bại.')
    } finally {
      setAvatarUploading(false)
    }
  }

  /**
   * Ap dung toa do vua chon tren ban do / vi tri hien tai - chi nhan sau khi reverse geocode xac nhan nam trong Viet
   * Nam (ung dung chi phuc vu noi dia); ngoai pham vi hoac loi mang thi keo ghim ve vi tri hop le gan nhat.
   */
  const applyPickedLocation = async (latValue: number, lngValue: number) => {
    setGeocodeError('')
    setGeocoding(true)
    try {
      const result = await reverseGeocode(latValue, lngValue)
      if (!result.supported) {
        setGeocodeError('Vị trí này nằm ngoài phạm vi hỗ trợ — ứng dụng chỉ hỗ trợ khu vực Việt Nam. Bạn chọn lại vị trí khác trên bản đồ.')
        setLocationResetSignal((n) => n + 1)
        return
      }
      setLocationLat(latValue.toFixed(6))
      setLocationLng(lngValue.toFixed(6))
      if (result.addressText) setAddressText(result.addressText)
      if (result.operatingArea) setOperatingArea(result.operatingArea)
      setFieldErrors((prev) => ({ ...prev, address: undefined, operatingArea: undefined }))
    } catch (error) {
      setGeocodeError(error instanceof Error ? error.message : 'Không xác minh được khu vực do lỗi mạng. Thử lại.')
      setLocationResetSignal((n) => n + 1)
    } finally {
      setGeocoding(false)
    }
  }

  /** Chon 1 goi y dia chi (da loc san Viet Nam) - dien ca toa do va khu vuc hoat dong. */
  const applySuggestion = (suggestion: ResolvedAddress) => {
    setGeocodeError('')
    setLocationLat(suggestion.lat.toFixed(6))
    setLocationLng(suggestion.lng.toFixed(6))
    setAddressText(suggestion.addressText)
    if (suggestion.operatingArea) setOperatingArea(suggestion.operatingArea)
    setLocationResetSignal((n) => n + 1)
    setFieldErrors((prev) => ({ ...prev, address: undefined, operatingArea: undefined }))
  }

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setFormError('Trình duyệt này không hỗ trợ lấy vị trí hiện tại.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => void applyPickedLocation(position.coords.latitude, position.coords.longitude),
      () => setFormError('Không lấy được vị trí hiện tại. Bạn nhập địa chỉ hoặc chọn trên bản đồ.'),
    )
  }

  /** Hoan tac moi thay doi chua luu ve gia tri lan tai/luu gan nhat. */
  const handleReset = () => {
    if (lastProfile) applyProfile(lastProfile)
    setFieldErrors({})
    setFormError('')
    setGeocodeError('')
  }

  /** Luu ho ten + dia chi + toa do (+ anh dai dien khi ho so moi). 3 truong bat buoc giong rule cu cua ProfilePage. */
  const handleSubmit = async () => {
    const nextErrors: typeof fieldErrors = { address: fieldErrors.address }
    if (!fullName.trim()) nextErrors.fullName = 'Nhập họ tên.'
    if (!operatingArea.trim()) nextErrors.operatingArea = 'Chọn địa chỉ để tự điền khu vực hoạt động.'
    if (!nextErrors.address && !addressText.trim()) nextErrors.address = 'Chọn địa chỉ.'
    setFieldErrors(nextErrors)
    if (nextErrors.fullName || nextErrors.operatingArea || nextErrors.address) {
      useToastStore.getState().pushToast('danger', 'Vui lòng điền đầy đủ thông tin bắt buộc.')
      return
    }
    setFormError('')
    setBusy(true)
    try {
      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        avatarUrl: avatarUrl ?? undefined,
        addressText: addressText.trim(),
        operatingArea: operatingArea.trim(),
        locationLat: locationLat.trim() ? Number(locationLat) : undefined,
        locationLng: locationLng.trim() ? Number(locationLng) : undefined,
      })
      applyProfile(updated)
      setIsNewProfile(false)
      useToastStore.getState().pushToast('success', 'Đã lưu thông tin cá nhân.')
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return null

  const phoneVerified = security ? security.phoneVerified : !!phone

  return (
    <div className="tc-cols-rail" style={{ '--tc-rail': '360px', gap: 'var(--sp-6)', alignItems: 'start' } as CSSProperties}>
      <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
        {loadError && <Alert tone="danger" title="Không tải được thông tin">{loadError}</Alert>}
        {isNewProfile && (
          <Alert tone="info" title="Bạn chưa có hồ sơ">Điền họ tên và địa chỉ bên dưới rồi bấm Lưu để tạo hồ sơ lần đầu.</Alert>
        )}
        {formError && <Alert tone="danger" title="Không lưu được">{formError}</Alert>}

        <Card padding="var(--sp-6)" style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-5)', flexWrap: 'wrap' }}>
          <Avatar name={fullName || 'Tài khoản'} src={avatarUrl ?? undefined} size={72} verified={kycStatus === 'VERIFIED'} />
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <strong style={{ fontSize: 'var(--fs-body-lg)', display: 'block' }}>Ảnh đại diện</strong>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 2 }}>
              Ảnh rõ mặt, không đeo kính râm. {isTasker ? 'Người đăng việc' : 'Người nhận việc'} thấy ảnh này trước khi chốt.
            </div>
            {avatarError && <span style={{ display: 'block', marginTop: 4, fontSize: 'var(--fs-xs)', color: 'var(--danger)' }}>{avatarError}</span>}
          </div>
          <Button
            variant="secondary"
            icon="upload"
            disabled={avatarUploading || busy}
            onClick={() => document.getElementById('settings-avatar-input')?.click()}
          >
            {avatarUploading ? 'Đang tải ảnh…' : 'Đổi ảnh'}
          </Button>
          <input
            id="settings-avatar-input"
            type="file"
            accept={ALLOWED_AVATAR_TYPES.join(',')}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleAvatarSelect(file)
              e.target.value = ''
            }}
          />
        </Card>

        <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
          <div>
            <h3>Thông tin cá nhân</h3>
            <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
              Đây là nơi duy nhất sửa họ tên, số điện thoại và địa chỉ. Trang Hồ sơ chỉ hiển thị lại phần công khai.
            </p>
          </div>

          <Field label="Họ và tên" required error={fieldErrors.fullName} hint="Tên hiện trong feed việc, tin nhắn, hồ sơ công khai và đánh giá.">
            <Input icon="user" value={fullName} onChange={(e) => setFullName(e.target.value)} disabled={busy} error={!!fieldErrors.fullName} />
          </Field>

          <Field label="Số điện thoại" hint="Dùng để đăng nhập, nhận thông báo việc. Đổi số luôn phải xác minh qua mã SMS.">
            <div className="flex gap-3 items-center flex-wrap">
              <Input icon="phone" style={{ flex: '1 1 200px' }} value={phone || 'Chưa xác minh'} readOnly disabled />
              <Button variant="secondary" icon="shield-check" disabled={busy} onClick={() => setShowPhoneDialog(true)}>
                {phone ? 'Đổi số' : 'Xác minh số điện thoại'}
              </Button>
            </div>
          </Field>

          <Field
            id="settings-field-address"
            label="Địa chỉ đầy đủ (riêng tư)"
            required
            error={fieldErrors.address}
            hint={isTasker
              ? 'Dùng để tính khoảng cách tới việc. Địa chỉ không hiện trên hồ sơ công khai — chỉ hiện khu vực và bán kính ưu tiên.'
              : 'Mặc định khi đăng việc và dùng khi xử lý khiếu nại. Hồ sơ công khai chỉ hiện khu vực lấy từ đây.'}
            style={highlighted === 'settings-field-address' ? HIGHLIGHT_STYLE : undefined}
          >
            <AddressAutocomplete
              value={addressText}
              onSelectSuggestion={applySuggestion}
              onValidityChange={(invalid) => setFieldErrors((prev) => ({ ...prev, address: invalid ? 'Chưa tìm được địa chỉ hợp lệ.' : undefined }))}
              disabled={busy}
            />
          </Field>

          <Field
            id="settings-field-operating-area"
            label="Khu vực hoạt động"
            required
            error={fieldErrors.operatingArea}
            hint="Tự điền theo địa chỉ — đây là phần duy nhất người khác thấy về nơi ở của bạn."
            style={highlighted === 'settings-field-operating-area' ? HIGHLIGHT_STYLE : undefined}
          >
            <Input icon="map-pin" value={operatingArea} readOnly disabled error={!!fieldErrors.operatingArea} />
          </Field>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="tc-label">Vị trí trên bản đồ</div>
              <Button variant="ghost" size="sm" icon="locate-fixed" onClick={handleUseCurrentLocation} disabled={busy}>Dùng vị trí hiện tại</Button>
            </div>
            <LocationPickerMap
              lat={locationLat.trim() ? Number(locationLat) : null}
              lng={locationLng.trim() ? Number(locationLng) : null}
              resetSignal={locationResetSignal}
              onPick={(pickedLat, pickedLng) => void applyPickedLocation(pickedLat, pickedLng)}
            />
            <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              {geocoding
                ? 'Đang tra địa chỉ từ toạ độ…'
                : locationLat && locationLng
                  ? `Toạ độ: ${locationLat}, ${locationLng} — bấm vào bản đồ hoặc kéo ghim để chỉnh.`
                  : 'Chưa có toạ độ — bấm vào bản đồ hoặc chọn một gợi ý ở ô Địa chỉ.'}
            </span>
            {geocodeError && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--danger)' }}>{geocodeError}</span>}
          </div>

          <div className="flex gap-3 flex-wrap">
            <Button size="lg" icon="check" disabled={busy || !dirty} onClick={() => void handleSubmit()}>
              {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
            {!isNewProfile && (
              <Button size="lg" variant="ghost" disabled={busy || !dirty} onClick={handleReset} style={{ border: 'var(--bw) solid var(--border)' }}>
                Hoàn tác
              </Button>
            )}
          </div>
        </Card>
      </div>

      <div className="tc-sticky-rail flex flex-col gap-5">
        <Card padding="var(--sp-5)">
          <div className="tc-label" style={{ marginBottom: 'var(--sp-2)' }}>Trạng thái xác minh</div>
          <DataRow label="Họ và tên" value={fullName || '—'} />
          {isTasker && <DataRow label="Danh tính (CCCD)" value={kycStatus ? KYC_LABEL[kycStatus] : '—'} strong={kycStatus === 'VERIFIED'} />}
          <DataRow label="Số điện thoại" value={phoneVerified ? 'Đã xác minh' : 'Chưa xác minh'} />
          <DataRow label="Email" value={security?.email ? 'Đã xác minh' : '—'} />
          <div className="flex gap-2 flex-wrap" style={{ marginTop: 'var(--sp-3)' }}>
            {isTasker && kycStatus === 'VERIFIED' && <Badge tone="brand" icon="badge-check">KYC đã duyệt</Badge>}
            {phoneVerified && <Badge tone="success" icon="phone">SĐT đã xác minh</Badge>}
            {security && (
              <Badge tone={security.twoFactorEnabled ? 'success' : 'warning'} icon="shield">
                {security.twoFactorEnabled ? '2 lớp đang bật' : '2 lớp đang tắt'}
              </Badge>
            )}
          </div>
          {isTasker && kycStatus && kycStatus !== 'VERIFIED' && (
            <Button variant="secondary" size="sm" block icon="id-card" style={{ marginTop: 'var(--sp-4)' }} onClick={() => navigate('/xac-thuc-danh-tinh')}>
              {kycStatus === 'VERIFYING' ? 'Xem hồ sơ xác minh' : 'Xác thực danh tính'}
            </Button>
          )}
        </Card>

        <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          <div className="tc-label">Thông tin nào hiển thị với ai</div>
          {/* Khop giao dien ho so cong khai theo vai (PublicProfileView.tsx): Tasker khong con hien email/SDT (2026-11-10); Poster van nhu cu. */}
          {[
            ['eye', 'Trên hồ sơ công khai', isTasker
              ? 'Họ tên, ảnh đại diện, khu vực hoạt động, bán kính ưu tiên, giờ rảnh, điểm đánh giá, số việc đã hoàn tất, % hoàn tất, % đúng giờ, giới thiệu, số năm kinh nghiệm và giá các kỹ năng đã xác minh'
              : 'Họ tên, ảnh đại diện, khu vực hoạt động, điểm đánh giá, số việc đã hoàn tất, loại địa điểm, nhóm việc thường thuê và giới thiệu'],
            ['lock', 'Chỉ bạn và hệ thống', isTasker ? 'Địa chỉ đầy đủ, toạ độ, giấy tờ CCCD' : 'Địa chỉ đầy đủ, toạ độ'],
          ].map(([icon, title, desc]) => (
            <div key={title} className="flex gap-3 items-start">
              <Icon name={icon} size={16} style={{ marginTop: 3, flex: '0 0 auto', color: 'var(--text-muted)' }} />
              <div>
                <strong style={{ fontSize: 'var(--fs-sm)' }}>{title}</strong>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{desc}</div>
              </div>
            </div>
          ))}
        </Card>

        <Alert tone="info" title="Vì sao chỉ có một địa chỉ">
          Địa chỉ ở đây là nguồn duy nhất: {isTasker ? 'dùng để tính bán kính nhận việc' : 'điền sẵn khi bạn đăng việc'} và hiển thị khu vực trên hồ sơ — không phải nhập lại ở nơi khác.
        </Alert>
      </div>

      {showPhoneDialog && (
        <PhoneChangeDialog
          currentPhone={phone || null}
          onClose={() => setShowPhoneDialog(false)}
          onChanged={(newPhone) => {
            setPhone(newPhone)
            setShowPhoneDialog(false)
          }}
        />
      )}
    </div>
  )
}

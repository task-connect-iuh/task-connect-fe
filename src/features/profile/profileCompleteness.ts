import type { AvailabilitySlotResponse, ProfileResponse, TaskerSkillResponse } from '../../api/users.ts'

/**
 * Logic thuan (khong React) cho khoi "Muc do hoan thien ho so" + "Con thieu gi" o trang Ho so (2026-11-09). Chi dua
 * tren du lieu that tu API, khong bia trong so. Mobile co ban port tuong ung (features/profile/profileCompleteness.ts).
 */

/** Noi xu ly 1 muc con thieu: trang Cai dat (kem truong can highlight), trang khac, hoac 1 truong ngay tren trang Ho so. */
export type CompletenessAction =
  | { kind: 'settings', focusField?: string }
  | { kind: 'route', to: string }
  | { kind: 'field', fieldId: string }

export interface CompletenessItem {
  key: string
  label: string
  /** Vi sao muc nay quan trong voi nguoi xem ho so. */
  why: string
  done: boolean
  action: CompletenessAction
}

interface CompletenessInput {
  role: 'poster' | 'tasker' | 'admin' | null
  profile: ProfileResponse | null
  bio: string
  skills: TaskerSkillResponse[]
  slots: AvailabilitySlotResponse[]
}

/** Danh sach muc theo vai tro dang xem - Tasker can them KYC/ky nang/ban kinh/lich, Poster can nhom viec/loai dia diem. */
export function buildCompleteness({ role, profile, bio, skills, slots }: CompletenessInput): CompletenessItem[] {
  const p = profile
  const items: CompletenessItem[] = [
    { key: 'avatar', label: 'Ảnh đại diện', why: 'Hồ sơ có ảnh rõ mặt được tin tưởng hơn.', done: !!p?.avatarUrl, action: { kind: 'settings' } },
    { key: 'phone', label: 'Số điện thoại đã xác minh', why: 'Cần để liên hệ khi việc đã chốt.', done: !!p?.phone, action: { kind: 'settings' } },
    { key: 'address', label: 'Địa chỉ & khu vực hoạt động', why: role === 'tasker' ? 'Quyết định việc nào lọt vào bán kính của bạn.' : 'Điền sẵn khi đăng việc.', done: !!p?.addressText && !!p?.operatingArea, action: { kind: 'settings', focusField: 'settings-field-address' } },
    { key: 'bio', label: 'Giới thiệu bản thân', why: 'Thứ người xem đọc đầu tiên khi so sánh hồ sơ.', done: bio.trim().length > 0, action: { kind: 'field', fieldId: 'profile-field-bio' } },
  ]
  if (role === 'tasker') {
    const hasVerifiedSkill = skills.some((s) => s.verificationStatus === 'VERIFIED')
    const scheduleDone = p?.availabilityMode === 'FLEXIBLE' || (p?.availabilityMode === 'CUSTOM' && slots.length > 0)
    items.push(
      { key: 'kyc', label: 'Xác thực danh tính', why: 'Bắt buộc trước khi khai báo kỹ năng và nhận việc.', done: p?.kycStatus === 'VERIFIED', action: { kind: 'route', to: '/xac-thuc-danh-tinh' } },
      { key: 'skills', label: 'Ít nhất 1 kỹ năng đã xác minh', why: 'Chưa có kỹ năng xác minh thì không ứng tuyển được.', done: hasVerifiedSkill, action: { kind: 'route', to: '/ho-so-nang-luc' } },
      { key: 'radius', label: 'Bán kính làm việc', why: 'AI dùng để gợi ý bạn cho việc gần.', done: p?.preferredRadiusKm != null, action: { kind: 'field', fieldId: 'profile-field-radius' } },
      { key: 'schedule', label: 'Lịch làm việc', why: 'Người đăng việc biết khi nào bạn rảnh.', done: !!scheduleDone, action: { kind: 'field', fieldId: 'profile-field-schedule' } },
    )
  } else if (role === 'poster') {
    items.push(
      { key: 'jobCategories', label: 'Nhóm việc thường thuê', why: 'Người nhận việc biết họ sẽ làm gì ở nhà bạn.', done: (p?.jobCategoryIds?.length ?? 0) > 0, action: { kind: 'field', fieldId: 'profile-field-job-categories' } },
      { key: 'locationType', label: 'Loại địa điểm', why: 'Điền sẵn mục Nơi làm việc khi đăng việc.', done: !!p?.locationType, action: { kind: 'field', fieldId: 'profile-field-location-type' } },
    )
  }
  return items
}

/** Phan tram hoan thien (lam tron), 0 neu khong co muc nao. */
export function completenessPercent(items: CompletenessItem[]): number {
  if (items.length === 0) return 0
  return Math.round((items.filter((i) => i.done).length / items.length) * 100)
}

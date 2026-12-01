import { apiFetch } from './client.ts'

// Khop dung enum that cua backend, xem vn.taskconnect.user.api.{KycStatus,SkillVerificationStatus,CertificationStatus}.
// KycStatus: NOT_SUBMITTED chi xuat hien o ProfileResponse.kycStatus (cot user_profiles.kyc_status) -
// ban ghi tung lan nop (KycStatusResponse.status) khong bao gio la NOT_SUBMITTED, thay vao do
// GET .../kyc-verifications/latest nem 404 USR-404-KYC_NOT_FOUND khi chua tung nop lan nao.
export type KycStatus = 'NOT_SUBMITTED' | 'VERIFYING' | 'VERIFIED' | 'REJECTED' | 'CANCELLED'
// Khop vn.taskconnect.user.api.Gender - chi hien thi lai cho Admin xet duyet, khong tham gia logic nghiep vu nao khac.
export type Gender = 'MALE' | 'FEMALE' | 'OTHER'
export type SkillVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CANCELLED'
export type CertificationStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED'
export type KycImageSide = 'FRONT' | 'BACK'
// Khop vn.taskconnect.user.api.LocationType - Task Poster tu khai bao trong phan "Gioi
// thieu ngan" tren ProfilePage.tsx, khong ap dung cho Tasker.
export type LocationType = 'NHA_RIENG' | 'CAN_HO_CHUNG_CU' | 'CUA_HANG' | 'VAN_PHONG'
// Khop vn.taskconnect.user.api.AvailabilityMode - che do lich lam viec Tasker tu khai bao.
export type AvailabilityMode = 'FLEXIBLE' | 'CUSTOM'

export interface ProfileResponse {
  accountId: string
  fullName: string | null
  avatarUrl: string | null
  addressText: string | null
  bio: string | null
  operatingArea: string | null
  locationLat: number | null
  locationLng: number | null
  preferredRadiusKm: number | null
  // locationType/arrivalNotes/jobCategoryIds: chi Poster dung toi (phan "Gioi thieu ngan"),
  // null/rong khi chua khai bao - xem V22/V23 o backend.
  locationType: LocationType | null
  arrivalNotes: string | null
  jobCategoryIds: string[] | null
  kycStatus: KycStatus
  email: string | null
  phone: string | null
  // Che do lich lam viec Tasker tu khai (FLEXIBLE/CUSTOM) - null neu chua khai bao, xem
  // V43__add_availability_mode_to_user_profiles.sql o backend.
  availabilityMode: AvailabilityMode | null
  // Trang thai nhan viec cua Tasker (2026-11-15, V115): "Dang nhan viec moi" (tat thi khong xuat hien trong goi y cho
  // Poster va khong nhan thong bao viec gap) va "Nhan viec gap" (chi bat duoc khi dang nhan viec moi).
  acceptingNewJobs: boolean
  acceptsUrgentJobs: boolean
}

// Mot nhom dich vu da VERIFIED, dung de hien badge "Da xac minh" tren ho so cong khai -
// xem PublicVerifiedSkillResponse.java o backend.
export interface PublicVerifiedSkillResponse {
  categoryId: string
  categoryName: string
  verifiedAt: string
  yearsExperience: number
  // Khoang gia Tasker tu khai cho nhom nay (VND), null khi khong khai - khai thi co du ca hai dau.
  priceMin: number | null
  priceMax: number | null
}

// bio la cong khai (khac addressText/toa do) - doan gioi thieu ban than nguoi dung chu dong
// viet de nguoi khac xem, xem PublicProfileResponse.java o backend. availability la lich
// ranh trong tuan cua Tasker (thu + khung gio), cap nhat ngay khi Tasker sua Lich lam viec.
export interface PublicProfileResponse {
  accountId: string
  fullName: string | null
  avatarUrl: string | null
  bio: string | null
  operatingArea: string | null
  // Ban kinh lam viec uu tien (km) Tasker tu khai, null neu chua khai bao.
  preferredRadiusKm: number | null
  // KYC da VERIFIED (chi dung/sai) va che do gio lam (FLEXIBLE = gio linh hoat) - hien tag tren the Tasker.
  identityVerified: boolean
  availabilityMode: AvailabilityMode | null
  // Phan 'Gioi thieu ngan' cua Poster: loai dia diem + ten cac nhom dich vu thuong thue (rong neu chua khai).
  locationType: LocationType | null
  jobCategoryNames: string[]
  verifiedSkills: PublicVerifiedSkillResponse[]
  availability: AvailabilitySlotResponse[]
  email: string | null
  phone: string | null
}

export interface UpdateProfilePayload {
  fullName?: string
  avatarUrl?: string
  addressText?: string
  bio?: string
  operatingArea?: string
  locationLat?: number
  locationLng?: number
  preferredRadiusKm?: number
  locationType?: LocationType
  arrivalNotes?: string
  // undefined = khong gui field nay (giu nguyen), [] = xoa het lua chon cu - khac nhau ro
  // rang o body JSON, xem UpdateProfileRequest.java.
  jobCategoryIds?: string[]
  availabilityMode?: AvailabilityMode
}

export interface AvatarUploadUrlResponse {
  uploadUrl: string
  publicUrl: string
  expiresAt: string
}

/** Ho so cua chinh minh - nem USR-404-PROFILE_NOT_FOUND neu chua tung PATCH lan nao (lazy-create). */
export function getMyProfile() {
  return apiFetch<ProfileResponse>('/users/me')
}

/** PATCH mot phan - field nao khong gui giu nguyen gia tri cu. Lan goi dau tien tao moi ho so. */
export function updateMyProfile(payload: UpdateProfilePayload) {
  return apiFetch<ProfileResponse>('/users/me', { method: 'PATCH', body: payload })
}

/**
 * Tasker doi trang thai nhan viec (PUT /users/me/work-status, 2026-11-15): "Dang nhan viec moi" va "Nhan viec gap". Luon
 * gui du ca hai; BE tu choi (400) neu acceptsUrgentJobs = true khi acceptingNewJobs = false nen tat nhan viec thi gui kem
 * acceptsUrgentJobs = false.
 */
export function updateMyWorkStatus(payload: { acceptingNewJobs: boolean; acceptsUrgentJobs: boolean }) {
  return apiFetch<ProfileResponse>('/users/me/work-status', { method: 'PUT', body: payload })
}

/** Ho so cong khai toi thieu cua mot tai khoan bat ky. */
export function getPublicProfile(accountId: string) {
  return apiFetch<PublicProfileResponse>(`/users/${accountId}`)
}

/** Xin presigned PUT URL de tu tai anh dai dien len S3 (public-read), dung publicUrl tra ve de PATCH /users/me sau. */
export function createAvatarUploadUrl(contentType: string) {
  return apiFetch<AvatarUploadUrlResponse>('/users/me/avatar-upload-url', { method: 'POST', body: { contentType } })
}

// ---------------------------------------------------------------------------
// KYC (xac thuc danh tinh) - chi Tasker duoc dan link tu FE, xem docs/PROGRESS-FE-USER-MODULE.md.
// ---------------------------------------------------------------------------

export interface KycUploadUrlResponse {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

export interface SubmitKycPayload {
  fullNameOnId: string
  // "yyyy-mm-dd", khop dinh dang value cua <input type="date"> - backend nhan LocalDate.
  dateOfBirth: string
  gender: Gender
  idNumber: string
  idCardFrontKey: string
  idCardBackKey: string
}

export interface KycStatusResponse {
  id: string
  status: KycStatus
  submittedAt: string
  reviewedAt: string | null
  rejectionReason: string | null
}

// Khac KycStatusResponse - co ho ten/ngay sinh/gioi tinh/so CCCD da giai ma va presigned URL
// xem anh, khop KycReviewDetailResponse.java. dateOfBirth/gender co the null cho ban ghi nop
// truoc V16. Dung cho nut "Xem hồ sơ đã gửi" o KycPage khi dang VERIFYING.
export interface KycDetailResponse {
  id: string
  accountId: string
  fullNameOnId: string
  dateOfBirth: string | null
  gender: Gender | null
  idNumber: string
  idCardFrontViewUrl: string
  idCardBackViewUrl: string
  status: KycStatus
  submittedAt: string
  reviewedAt: string | null
  rejectionReason: string | null
}

/** Xin presigned PUT URL rieng tu de tu tai anh CCCD (mat truoc/sau) len S3, khong co publicUrl. */
export function createKycUploadUrl(side: KycImageSide, contentType: string) {
  return apiFetch<KycUploadUrlResponse>('/users/me/kyc-verifications/upload-url', {
    method: 'POST',
    body: { side, contentType },
  })
}

/** Nop ho so KYC moi - loi USR-409-KYC_ALREADY_VERIFYING/USR-409-KYC_ALREADY_VERIFIED neu dang co lan nop hop le. */
export function submitKyc(payload: SubmitKycPayload) {
  return apiFetch<KycStatusResponse>('/users/me/kyc-verifications', { method: 'POST', body: payload })
}

/** Trang thai lan nop KYC gan nhat - nem USR-404-KYC_NOT_FOUND neu chua tung nop (FE hieu la "chua xac thuc"). */
export function getMyLatestKyc() {
  return apiFetch<KycStatusResponse>('/users/me/kyc-verifications/latest')
}

/** Tu huy lan nop KYC cua chinh minh khi con dang VERIFYING - loi USR-409-KYC_NOT_PENDING_REVIEW neu da duoc xu ly. */
export function cancelMyKyc(kycVerificationId: string) {
  return apiFetch<KycStatusResponse>(`/users/me/kyc-verifications/${kycVerificationId}/cancel`, { method: 'PATCH' })
}

/** Chi tiet day du lan nop KYC gan nhat cua chinh minh (ho ten, ngay sinh, so CCCD da giai ma, URL xem anh) - dung cho nut "Xem hồ sơ đã gửi". */
export function getMyLatestKycDetail() {
  return apiFetch<KycDetailResponse>('/users/me/kyc-verifications/latest/detail')
}

// ---------------------------------------------------------------------------
// Danh muc dich vu + yeu cau chung chi (Master Data, dung lam du lieu cho form khai ky nang).
// ---------------------------------------------------------------------------

export interface ServiceCategoryResponse {
  id: string
  code: string
  name: string
  description: string | null
  minExperienceYears: number
}

export interface CertificateTypeResponse {
  id: string
  code: string
  name: string
  issuingAuthority: string | null
  description: string | null
}

export interface CategoryCertificateRequirementResponse {
  certificateTypeId: string
  certificateTypeCode: string
  certificateTypeName: string
  mandatory: boolean
  minExperienceYears: number
}

export function listServiceCategories() {
  return apiFetch<ServiceCategoryResponse[]>('/users/service-categories')
}

export function listCertificateTypes() {
  return apiFetch<CertificateTypeResponse[]>('/users/certificate-types')
}

/** Chung chi duoc chap nhan cho 1 category - quan he OR giua cac dong, chi can 1 duoc duyet la du. */
export function listCertificateRequirements(categoryId: string) {
  return apiFetch<CategoryCertificateRequirementResponse[]>(`/users/service-categories/${categoryId}/certificate-requirements`)
}

// ---------------------------------------------------------------------------
// Ho so ky nang Tasker gop nop chung chi (chi Tasker, hasRole('TASKER') o backend).
// ---------------------------------------------------------------------------

export interface CertificateUploadUrlResponse {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

export interface SubmitSkillPayload {
  categoryId: string
  yearsExperience: number
  priceMin?: number
  priceMax?: number
  certificateTypeId: string
  certificateNumber?: string
  issuingAuthority?: string
  issuedDate?: string
  expiryDate?: string
  fileKey: string
  experienceProofUrl?: string
  claimedExperienceYears?: number
}

export interface TaskerSkillResponse {
  categoryId: string
  yearsExperience: number
  priceMin: number | null
  priceMax: number | null
  verificationStatus: SkillVerificationStatus
  verifiedAt: string | null
  // Dung de goi cancelMyCertification khi verificationStatus === 'PENDING' - null neu chua
  // tung nop lan nao (hiem, TaskerSkillResponse chi ton tai sau it nhat 1 lan submitSkill).
  latestCertificationId: string | null
  latestCertificationStatus: CertificationStatus | null
  latestCertificationRejectionReason: string | null
  // Rut gon tu lan nop chung chi gan nhat - dung ve the tom tat (khong can goi rieng
  // getMyCertifications). null neu chua tung nop lan nao.
  latestCertificateNumber: string | null
  latestIssuingAuthority: string | null
  latestIssuedDate: string | null
}

/** Xin presigned PUT URL rieng tu de tu tai file chung chi (anh hoac PDF) len S3. */
export function createCertificateUploadUrl(categoryId: string, contentType: string) {
  return apiFetch<CertificateUploadUrlResponse>(`/users/me/tasker-skills/${categoryId}/certificate-upload-url`, {
    method: 'POST',
    body: { contentType },
  })
}

/** Dang ky (hoac nop lai sau REJECTED) ky nang cho 1 category kem chung chi - chan cung neu KYC chua VERIFIED. */
export function submitSkill(payload: SubmitSkillPayload) {
  return apiFetch<TaskerSkillResponse>('/users/me/tasker-skills', { method: 'POST', body: payload })
}

/** Danh sach moi category chinh chu da khai bao, kem trang thai chung chi gan nhat. */
export function getMySkills() {
  return apiFetch<TaskerSkillResponse[]>('/users/me/tasker-skills')
}

// Khop dung CertificationReviewResponse.java o backend - dung chung cho Admin xet duyet va
// chinh chu Tasker tu xem lai qua nut "Xem chi tiet".
export interface CertificationDetailResponse {
  id: string
  certificateTypeId: string
  certificateNumber: string | null
  issuingAuthority: string | null
  issuedDate: string | null
  expiryDate: string | null
  fileViewUrl: string
  experienceProofUrl: string | null
  claimedExperienceYears: number | null
  status: CertificationStatus
  rejectionReason: string | null
  submittedAt: string
  reviewedAt: string | null
}

/** Chinh chu Tasker tu xem lai toan bo lich su nop chung chi cua minh cho 1 category - dung cho nut "Xem chi tiet". */
export function getMyCertifications(categoryId: string) {
  return apiFetch<CertificationDetailResponse[]>(`/users/me/tasker-skills/${categoryId}/certifications`)
}

/** Tu huy 1 lan nop chung chi cua chinh minh khi con dang PENDING_REVIEW - loi USR-409-CERTIFICATION_NOT_PENDING_REVIEW neu da duoc xu ly. */
export function cancelMyCertification(certificationId: string) {
  return apiFetch<TaskerSkillResponse>(`/users/me/tasker-certifications/${certificationId}/cancel`, { method: 'PATCH' })
}

// ---------------------------------------------------------------------------
// Lich ranh Tasker - doc lap voi KYC/ky nang, khong qua duyet.
// ---------------------------------------------------------------------------

export interface AvailabilitySlotResponse {
  id: string
  dayOfWeek: number
  startTime: string
  endTime: string
}

export interface AvailabilitySlotPayload {
  dayOfWeek: number
  startTime: string
  endTime: string
}

export function addAvailabilitySlot(payload: AvailabilitySlotPayload) {
  return apiFetch<AvailabilitySlotResponse>('/users/me/tasker-availability', { method: 'POST', body: payload })
}

export function getMyAvailabilitySlots() {
  return apiFetch<AvailabilitySlotResponse[]>('/users/me/tasker-availability')
}

export function updateAvailabilitySlot(slotId: string, payload: Partial<AvailabilitySlotPayload>) {
  return apiFetch<AvailabilitySlotResponse>(`/users/me/tasker-availability/${slotId}`, { method: 'PATCH', body: payload })
}

export function deleteAvailabilitySlot(slotId: string) {
  return apiFetch<void>(`/users/me/tasker-availability/${slotId}`, { method: 'DELETE' })
}

// ---------------------------------------------------------------------------
// So dia chi Poster tu luu de chon nhanh khi dang viec (vd "Nha", "Cong ty") - giong so dia
// chi giao hang Shopee, doc lap voi addressText cua ho so va cua tung tin dang.
// ---------------------------------------------------------------------------

export interface SavedAddressResponse {
  id: string
  label: string
  addressText: string
  lat: number
  lng: number
  locationType: LocationType | null
  arrivalNotes: string | null
}

export interface SavedAddressPayload {
  label: string
  addressText: string
  lat: number
  lng: number
  locationType?: LocationType
  arrivalNotes?: string
}

/** Luu mot dia chi moi - chi tai khoan mang role TASK_POSTER goi duoc. */
export function addSavedAddress(payload: SavedAddressPayload) {
  return apiFetch<SavedAddressResponse>('/users/me/saved-addresses', { method: 'POST', body: payload })
}

/** Toan bo dia chi da luu cua chinh minh, moi luu gan day nhat truoc. */
export function getMySavedAddresses() {
  return apiFetch<SavedAddressResponse[]>('/users/me/saved-addresses')
}

export function updateSavedAddress(addressId: string, payload: Partial<SavedAddressPayload>) {
  return apiFetch<SavedAddressResponse>(`/users/me/saved-addresses/${addressId}`, { method: 'PATCH', body: payload })
}

export function deleteSavedAddress(addressId: string) {
  return apiFetch<void>(`/users/me/saved-addresses/${addressId}`, { method: 'DELETE' })
}

/** Khop ProfileViewStatsResponse.java - so luot xem ho so cong khai trong N ngay qua (moi lan tai khoan khac mo ho so = 1). */
export interface ProfileViewStats {
  days: number
  viewCount: number
}

/** GET /users/me/profile-views - luot xem ho so cong khai cua chinh minh (mac dinh 30 ngay qua). */
export function getMyProfileViews() {
  return apiFetch<ProfileViewStats>('/users/me/profile-views')
}

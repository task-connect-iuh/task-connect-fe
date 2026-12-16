import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Checkbox } from '@ds/components/forms/Checkbox'
import { Chip } from '@ds/components/core/Chip'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { Dialog } from '@ds/components/feedback/Dialog'
import { Field } from '@ds/components/forms/Field'
import { Icon } from '@ds/components/core/Icon'
import { Input } from '@ds/components/forms/Input'
import { QuickAmountChips } from '../../../components/QuickAmountChips.tsx'
import { MoneyAmount } from '@ds/components/marketplace/MoneyAmount'
import { Select } from '../../../components/Select.tsx'
import { Textarea } from '@ds/components/forms/Textarea'
import { AppShell } from '../../../components/AppShell.tsx'
import { AddressAutocomplete } from '../../../components/AddressAutocomplete.tsx'
import { ClarifyAssistantDialog } from '../components/ClarifyAssistantDialog.tsx'
import { DialogViewport } from '../../../components/DialogViewport.tsx'
import { ImageLightbox } from '../../booking/components/ImageLightbox.tsx'
import LatticeLoader from '../../../components/LatticeLoader.tsx'
import { LocationPickerMap } from '../../../components/LocationPickerMap.tsx'
import { TimeSelect } from '../../../components/TimeSelect.tsx'
import { analyzeTaskImage, createTask, createTaskImageUploadUrl, suggestTaskPrice } from '../../../api/tasks.ts'
import type { ClarifyingQuestionResponse, SuppliesStatus } from '../../../api/tasks.ts'
import { addSavedAddress, deleteSavedAddress, getMyProfile, getMySavedAddresses, listServiceCategories } from '../../../api/users.ts'
import type { LocationType, SavedAddressResponse, ServiceCategoryResponse } from '../../../api/users.ts'
import { ApiError } from '../../../api/client.ts'
import { reverseGeocode } from '../../../utils/geocoding.ts'
import type { ResolvedAddress } from '../../../utils/geocoding.ts'
import { LOCATION_TYPE_OPTIONS } from '../../../utils/locationType.ts'
import { SUPPLIES_STATUS_OPTIONS } from '../../../utils/suppliesStatus.ts'
import { uploadFileToPresignedUrl } from '../../../utils/s3Upload.ts'
import {
  BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, BUDGET_RANGE_MESSAGE,
  buildScheduledAtIso, formatThousandVnd, formatVnd, todayDateString,
} from '../../../utils/taskForm.ts'
import { formatLead, isUrgentSchedule, scheduleLeadError, URGENT_SCHEDULE_NOTE, useTaskTimingParams } from '../../../features/tasks/taskTiming.ts'
import { useImageLightbox } from '../../../utils/useImageLightbox.ts'
import { useToastStore } from '../../../stores/useToastStore.ts'

const MAX_IMAGES = 5
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
// Gioi han so dia chi da luu toi da moi tai khoan - khop MAX_SAVED_ADDRESSES_PER_ACCOUNT ben BE
// (SavedAddressService), chot cung nguoi dung 2026-09-14.
const MAX_SAVED_ADDRESSES = 5
// So Tasker uoc tinh khong con o nhap tren giao dien (theo yeu cau nguoi dung) - luon gui 1,
// dung nghia voi OQ-08 da chot tam: truong nay chi de hien thi, khong co nghia he thong.
const DEFAULT_ESTIMATED_WORKERS_NEEDED = 1
// Ty le phi nen tang DA CHOT (docs/02-source-of-truth.md, 8%) - dung o day CHI de xem truoc
// so tien o rail ben phai, khong phai tinh toan that. Tinh toan escrow that (khi module
// Payment ton tai) phai doc tu admin.system_parameters, khong hardcode - xem 02-source-of-truth.md.
const PLATFORM_FEE_RATE = 0.08

interface PendingImage {
  // Ten duy nhat tren client de lam key/xoa - khong lien quan gi den id tren BE.
  localId: string
  file: File
  previewUrl: string
  publicUrl: string | null
  uploading: boolean
  error?: string
}

/**
 * Dang cong viec (UC06 toi gian) - UC06, chi tao. Xem/sua/huy va UC10/UC11 (Tasker
 * ung tuyen, Poster xac nhan) lam dot sau, xem docs/PROGRESS-TASK-POSTER-MODULE.md.
 * Dia diem cong viec (addressText/lat/lng/locationType/arrivalNotes, nhom trong khoi "Noi
 * lam viec") la truong rieng cua Task, KHONG lay tu ho so (user_profiles) - Poster co the
 * dang viec o noi khac noi ho dang o. Chon dia diem theo dung 2 huong cua ProfilePage.tsx (go
 * dia chi + chon tu dropdown goi y, hoac bam/keo ghim tren ban do, kem nut "Dung vi tri hien
 * tai") - lat/lng khong con o nhap rieng tren giao dien nhung van la truong bat buoc gui
 * xuong BE, suy ra tu 1 trong 2 cach chon do. Ca 5 truong trong khoi "Noi lam viec" deu dien
 * san tu ho so Poster luc mo trang (1 lan luc mount, khong dong bo 2 chieu ve sau, xem
 * useEffect ben duoi) nhung sua duoc rieng, CHi ap dung cho tin dang nay - locationType/
 * arrivalNotes khong bat buoc. Ngan sach va thoi gian mong muon deu tuy chon (khong bat
 * buoc) theo quyet dinh da chot voi nguoi dung. Chi role TASK_POSTER vao duoc trang nay
 * (RoleGuard o App.tsx). Tinh trang vat tu (suppliesStatus) bat buoc chon, KHONG co gia tri
 * mac dinh - khac locationType/arrivalNotes. Mo ta them (suppliesNote) luon tuy chon, chi
 * HIEN khi chon FULL/PARTIAL, an han khoi DOM (khong disable) khi chon UNKNOWN.
 */
export function PostTaskPage() {
  const navigate = useNavigate()
  const { minLeadMinutes, urgentWindowHours } = useTaskTimingParams()
  const [categories, setCategories] = useState<ServiceCategoryResponse[] | null>(null)
  const [categoriesError, setCategoriesError] = useState('')
  // Id cong viec vua tao xong, dung de hien dialog hoi "xem Tasker gợi ý ngay khong" truoc khi
  // dieu huong di - null nghia la chua dang xong (form van dang hien), khong lien quan errors.
  const [createdTaskId, setCreatedTaskId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [addressText, setAddressText] = useState('')
  // Chuoi rong nghia la chua chon vi tri nao - giu dang chuoi (giong ProfilePage.tsx) de de
  // phan biet "chua chon" (rong) voi "0" (toa do hop le tren xich dao/kinh tuyen goc).
  const [locationLat, setLocationLat] = useState('')
  const [locationLng, setLocationLng] = useState('')
  const [locationResetSignal, setLocationResetSignal] = useState(0)
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState('')
  // Loai dia diem + luu y khi toi noi - cung dien san tu ho so nhu addressText/lat/lng ben
  // tren, nhung la truong RIENG cua Task (xem CreateTaskPayload.locationType/arrivalNotes).
  const [locationType, setLocationType] = useState<LocationType | ''>('')
  const [arrivalNotes, setArrivalNotes] = useState('')
  // Tinh trang vat tu - bat buoc chon, KHONG co gia tri mac dinh (khac locationType o tren).
  // suppliesNote chi hien khi FULL/PARTIAL, an han khoi DOM (khong disable) khi UNKNOWN.
  const [suppliesStatus, setSuppliesStatus] = useState<SuppliesStatus | ''>('')
  const [suppliesNote, setSuppliesNote] = useState('')
  // So dia chi tu luu de chon nhanh (giong so dia chi giao hang Shopee) - doc lap voi
  // addressText/lat/lng/locationType/arrivalNotes o tren, chi la danh sach goi y de dien
  // nhanh ca 5 truong cung luc. selectedSavedAddressId chi de highlight Chip dang chon,
  // khong anh huong logic submit (van gui addressText/lat/lng hien tai trong form).
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressResponse[]>([])
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string | null>(null)
  const [showSaveAddressForm, setShowSaveAddressForm] = useState(false)
  const [newAddressLabel, setNewAddressLabel] = useState('')
  const [savingAddress, setSavingAddress] = useState(false)
  const [savedAddressError, setSavedAddressError] = useState('')
  // Luu don vi NGHIN dong (nguoi dung go "50" nghia la 50.000 d) - nhan 1000 truoc khi gui BE,
  // giong o gia tham khao cua Tasker. Rong = khong dat ngan sach, hien thi "thoa thuan".
  const [budget, setBudget] = useState('')
  // Ngay + gio mong muon, tach rieng thay vi 1 <input type="datetime-local"> - trinh duyet cho
  // go phut le (vd "00:01"), BE nhan Instant.parse() nghiem ngat (ISO-8601 co giay + timezone)
  // nen bao loi "khong doc duoc body" khi gio khong co giay/mui gio. Dung lai TimeSelect (da
  // co san o Lich lam viec cua ProfilePage.tsx) de gio chi chon duoc theo moc 15 phut, ghep
  // voi ngay thanh Instant hop le luc submit (xem buildScheduledAtIso).
  const [scheduledDate, setScheduledDate] = useState('')
  const [scheduledTime, setScheduledTime] = useState('09:00')
  const [images, setImages] = useState<PendingImage[]>([])
  // Dang goi POST /tasks/analyze-image cho anh dau tien da tai xong - chan bam lai nut trong
  // luc cho, khong lien quan gi den uploadingCount (tai anh len S3 va phan tich la 2 buoc doc lap).
  const [analyzingImage, setAnalyzingImage] = useState(false)
  // null = modal "Hoi them" dang dong. Mo tu dong khi goi y tu anh khong du tin chon category
  // nhung co cau hoi lam ro kem theo - xem handleAnalyzeImage/ClarifyAssistantDialog.tsx.
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyingQuestionResponse[] | null>(null)
  // Xac nhan "hieu cach tien tam giu hoat dong" - chan nut Dang viec, giong mau tham khao
  // (poster/PostJobScreen.jsx). Ban than viec dang cong viec dot nay CHUA giu tien that (chua
  // co Booking/Payment) - checkbox nay la buoc UX chuan bi truoc cho luc co escrow that.
  const [understandsEscrow, setUnderstandsEscrow] = useState(false)

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  // null = chua tai xong ho so (chua biet), false = chua co so xac minh, true = da co. profile.phone
  // chi khac null khi da xac minh qua Firebase Phone Auth (PATCH /auth/me/phone luon ghi phone +
  // phone_verified_at cung luc, xem docs/DECISIONS-LOG.md #33) - khong co truong hop phone khac null
  // ma chua xac minh, nen dung thang gia tri nay lam dieu kien chan nut Dang viec.
  const [phoneVerified, setPhoneVerified] = useState<boolean | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const lightbox = useImageLightbox()

  useEffect(() => {
    // "?? []" vi backend tra 204 No Content khi chua co nhom dich vu nao - apiFetch() luc do
    // tra ve undefined, setCategories(undefined) lam categories khong bao gio truthy, dropdown
    // "Nhom dich vu" ket o "Dang tai..." vinh vien (2026-12-01).
    listServiceCategories()
      .then((list) => setCategories(list ?? []))
      .catch((error) => setCategoriesError(error instanceof ApiError ? error.message : 'Không tải được danh sách nhóm dịch vụ.'))
  }, [])

  useEffect(() => {
    // "?? []" vi backend tra 204 No Content (payload=null) khi chua luu dia chi nao - apiFetch()
    // luc do tra ve "data" la undefined chu khong phai mang rong, setSavedAddresses(undefined)
    // se lam savedAddresses.length o duoi crash (2026-12-01, phat hien khi profile Poster chua
    // tung luu dia chi nao thi vao PostTaskPage trang bi trang).
    getMySavedAddresses()
      .then((list) => setSavedAddresses(list ?? []))
      .catch(() => {})
  }, [])

  // Dien san dia chi cong viec tu ho so ca nhan (neu co) ngay luc vao trang, cho tien - Poster
  // van sua lai thoai mai vi day chi la gia tri goi y ban dau, khong khoa cung: addressText/
  // lat/lng cua Task la truong RIENG, doc lap voi ho so (xem Javadoc dau file) - dien san
  // KHONG bien no thanh dong bo 2 chieu, chi copy 1 lan luc mount. Chua co ho so
  // (USR-404-PROFILE_NOT_FOUND) hoac ho so chua khai bao dia chi/toa do: bo qua, giu form
  // rong nhu cu.
  useEffect(() => {
    getMyProfile()
      .then((profile) => {
        // Guard "profile &&" - apiFetch() co the tra ve undefined (vd BE phan hoi 204/data rong,
        // xem ghi chu o getMySavedAddresses() phia tren), truoc day doc thang profile.addressText
        // se crash trang trang (2026-12-01).
        if (!profile) return
        if (profile.addressText && profile.locationLat != null && profile.locationLng != null) {
          setAddressText(profile.addressText)
          setLocationLat(profile.locationLat.toFixed(6))
          setLocationLng(profile.locationLng.toFixed(6))
        }
        if (profile.locationType) setLocationType(profile.locationType)
        if (profile.arrivalNotes) setArrivalNotes(profile.arrivalNotes)
        setPhoneVerified(!!profile.phone)
      })
      .catch(() => setPhoneVerified(false))
  }, [])

  const uploadingCount = images.filter((img) => img.uploading).length

  /**
   * Ap dung 1 toa do vua chon (bam/keo ghim tren ban do, hoac nut "Dung vi tri hien tai") -
   * CHI luu vao toa do/dia chi SAU KHI xac nhan qua reverse geocode la nam trong Viet Nam
   * (cung logic ProfilePage.tsx - xem utils/geocoding.ts "supported"). Ngoai Viet Nam hoac
   * loi mang: khong doi field nao, chi bao loi va keo ghim tro ve vi tri hop le gan nhat qua
   * resetSignal.
   */
  const applyPickedLocation = async (latValue: number, lngValue: number) => {
    setGeocodeError('')
    setGeocoding(true)
    try {
      const result = await reverseGeocode(latValue, lngValue)
      if (!result.supported) {
        setGeocodeError('Vị trí này nằm ngoài phạm vi hỗ trợ — ứng dụng chỉ hỗ trợ khu vực Việt Nam. Toạ độ chưa được lưu, bạn chọn lại vị trí khác trên bản đồ.')
        setLocationResetSignal((n) => n + 1)
        return
      }
      setLocationLat(latValue.toFixed(6))
      setLocationLng(lngValue.toFixed(6))
      if (result.addressText) setAddressText(result.addressText)
      setSelectedSavedAddressId(null)
      setErrors((prev) => ({ ...prev, addressText: '' }))
    } catch (error) {
      setGeocodeError(error instanceof Error ? error.message : 'Không xác minh được khu vực do lỗi mạng. Toạ độ chưa được lưu, thử lại.')
      setLocationResetSignal((n) => n + 1)
    } finally {
      setGeocoding(false)
    }
  }

  /** Ap dung 1 goi y duoc chon tu dropdown autocomplete o o Dia chi - cung logic ProfilePage.tsx. */
  const applySuggestion = (suggestion: ResolvedAddress) => {
    setGeocodeError('')
    setLocationLat(suggestion.lat.toFixed(6))
    setLocationLng(suggestion.lng.toFixed(6))
    setAddressText(suggestion.addressText)
    setLocationResetSignal((n) => n + 1)
    setSelectedSavedAddressId(null)
    setErrors((prev) => ({ ...prev, addressText: '' }))
  }

  /** AddressAutocomplete bao ve day khi khong tim ra goi y nao cho van ban dang go - chan nut Dang viec. */
  const handleAddressValidity = (invalid: boolean) => {
    setErrors((prev) => ({ ...prev, addressText: invalid ? 'Không tìm thấy địa chỉ này. Hãy chọn địa chỉ khác hoặc chọn vị trí trên bản đồ.' : '' }))
  }

  /**
   * Chon 1 dia chi da luu tu Chip - dien ca 5 truong (dia chi/toa do/loai dia diem/luu y)
   * cung luc, ke ca truong nao dang rong o dia chi da luu (vd locationType null se xoa
   * lua chon dang co, khac ngu nghia PATCH "null = khong doi" o cac form khac trong app -
   * o day la GAN GIA TRI vao form dang sua, khong phai PATCH mot phan).
   */
  const applySavedAddress = (address: SavedAddressResponse) => {
    setGeocodeError('')
    setAddressText(address.addressText)
    setLocationLat(address.lat.toFixed(6))
    setLocationLng(address.lng.toFixed(6))
    setLocationType(address.locationType ?? '')
    setArrivalNotes(address.arrivalNotes ?? '')
    setLocationResetSignal((n) => n + 1)
    setSelectedSavedAddressId(address.id)
    setErrors((prev) => ({ ...prev, addressText: '' }))
  }

  const handleDeleteSavedAddress = async (addressId: string) => {
    try {
      await deleteSavedAddress(addressId)
      setSavedAddresses((prev) => prev.filter((a) => a.id !== addressId))
      setSelectedSavedAddressId((prev) => (prev === addressId ? null : prev))
    } catch (error) {
      useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không xoá được địa chỉ.')
    }
  }

  /** Luu dia chi dang dien trong form (addressText/toa do/loai dia diem/luu y hien tai) thanh 1 dia chi moi de chon nhanh lan sau. */
  const handleSaveCurrentAddress = async () => {
    if (!newAddressLabel.trim()) {
      setSavedAddressError('Nhập tên gợi nhớ, vd "Nhà", "Công ty".')
      return
    }
    setSavedAddressError('')
    setSavingAddress(true)
    try {
      const created = await addSavedAddress({
        label: newAddressLabel.trim(),
        addressText: addressText.trim(),
        lat: Number(locationLat),
        lng: Number(locationLng),
        locationType: locationType || undefined,
        arrivalNotes: arrivalNotes.trim() || undefined,
      })
      setSavedAddresses((prev) => [created, ...prev])
      setSelectedSavedAddressId(created.id)
      setShowSaveAddressForm(false)
      setNewAddressLabel('')
      useToastStore.getState().pushToast('success', 'Đã lưu địa chỉ.')
    } catch (error) {
      setSavedAddressError(error instanceof ApiError ? error.message : 'Không lưu được địa chỉ.')
    } finally {
      setSavingAddress(false)
    }
  }

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setFormError('Trình duyệt này không hỗ trợ lấy vị trí hiện tại.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => void applyPickedLocation(position.coords.latitude, position.coords.longitude),
      () => setFormError('Không lấy được vị trí hiện tại. Bạn chọn địa chỉ hoặc chọn trên bản đồ.'),
    )
  }

  /** Chon them anh (toi da 5 tam, giu nhung tam da co) - moi anh xin 1 presigned URL rieng va tu tai len S3 ngay. */
  const handlePickImages = async (fileList: FileList) => {
    const remainingSlots = MAX_IMAGES - images.length
    const picked = Array.from(fileList).slice(0, remainingSlots)
    const invalid = picked.find((file) => !ALLOWED_IMAGE_TYPES.includes(file.type))
    if (invalid) {
      setErrors((prev) => ({ ...prev, images: 'Chỉ nhận ảnh JPEG/PNG/WEBP.' }))
      return
    }
    setErrors((prev) => ({ ...prev, images: '' }))

    const pendingEntries: PendingImage[] = picked.map((file) => ({
      localId: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
      file,
      previewUrl: URL.createObjectURL(file),
      publicUrl: null,
      uploading: true,
    }))
    setImages((prev) => [...prev, ...pendingEntries])

    for (const entry of pendingEntries) {
      try {
        const { uploadUrl, publicUrl } = await createTaskImageUploadUrl(entry.file.type)
        await uploadFileToPresignedUrl(uploadUrl, entry.file)
        setImages((prev) => prev.map((img) => (img.localId === entry.localId ? { ...img, uploading: false, publicUrl } : img)))
      } catch (error) {
        const message = error instanceof ApiError || error instanceof Error ? error.message : 'Tải ảnh lên thất bại.'
        setImages((prev) => prev.map((img) => (img.localId === entry.localId ? { ...img, uploading: false, error: message } : img)))
      }
    }
  }

  /** Bo 1 anh da chon (chua submit thi khong con anh huong gi den BE, file da tai len S3 chi don gian khong duoc dua vao imageUrls). */
  const handleRemoveImage = (localId: string) => {
    setImages((prev) => {
      const target = prev.find((img) => img.localId === localId)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((img) => img.localId !== localId)
    })
  }

  /**
   * Goi y dien form (tieu de/mo ta/danh muc/ngan sach) tu anh DAU TIEN da tai len S3 xong (co
   * publicUrl, khong loi) - Poster xem va sua/xoa tuy y truoc khi bam "Dang việc", khong rang
   * buoc gi. KHONG dong den thoi gian mong muon - anh khong the hien thi thu nay (quyet dinh
   * da chot voi nguoi dung). Sau khi dien tieu de/mo ta/danh muc tu anh, GOI TIEP goi y gia
   * (suggestTaskPrice) dua tren chinh noi dung vua dien - 2 buoc rieng o BE (AiFacade.
   * suggestTaskFromImage khac AiFacade.embed) nhung gop lam MOT thao tac tren UI (yeu cau nguoi
   * dung: "1 lan bam, dien ca title/description/category/gia"). available=false o buoc nao
   * (het quota AI/loi mang, hoac chua du du lieu gia tuong tu) chi hien toast/bo qua truong do,
   * khong chan Poster tiep tuc tu dien tay.
   */
  const handleAnalyzeImage = async () => {
    const readyImage = images.find((img) => img.publicUrl && !img.uploading && !img.error)
    if (!readyImage?.publicUrl) return
    setAnalyzingImage(true)
    try {
      const result = await analyzeTaskImage(readyImage.publicUrl)
      if (!result.available) {
        useToastStore.getState().pushToast('danger', 'Không phân tích được ảnh lúc này, bạn tự nhập thông tin nhé.')
        return
      }
      if (result.title) setTitle(result.title)
      if (result.description) setDescription(result.description)
      if (result.suggestedCategoryId) setCategoryId(result.suggestedCategoryId)
      useToastStore.getState().pushToast('success', 'Đã điền gợi ý từ ảnh — kiểm tra lại trước khi đăng.')

      // Co cau hoi lam ro la tin hieu DOC LAP voi suggestedCategoryId - mo ta co the da du de
      // xac dinh category nhung van qua chung (vd chi mo ta hinh dang thiet bi, chua neu ro su
      // co gi dang xay ra), giong bac si hoi them trieu chung du da biet benh nhan den vi khoa
      // nao (xem ClarifyAssistantDialog.tsx, .claude/rules/15-ai-module.md "chuc nang 4"). Tu
      // dong mo modal bat ke suggestedCategoryId co gia tri hay khong - khong chan gi ca, Poster
      // bam "De sau" bat ky luc nao.
      if (result.clarifyingQuestions.length > 0) {
        setClarifyQuestions(result.clarifyingQuestions)
      }

      // Goi y gia dua tren chinh title/description/category vua dien (fallback ve gia tri dang
      // co san tren form neu AI khong tra ve tung truong) - bo qua neu khong xac dinh duoc
      // categoryId nao (ca AI lan Poster deu chua chon), khong the so sanh cheo category.
      const priceTitle = result.title ?? title
      const priceDescription = result.description ?? description
      const priceCategoryId = result.suggestedCategoryId ?? categoryId
      if (priceCategoryId && priceTitle && priceDescription) {
        try {
          const priceResult = await suggestTaskPrice(priceCategoryId, priceTitle, priceDescription)
          if (priceResult.available && priceResult.suggestedAmount) {
            setBudget(String(Math.round(priceResult.suggestedAmount / 1000)))
            useToastStore.getState().pushToast('success', `Đã gợi ý mức giá dựa trên ${priceResult.sampleSize} việc tương tự — bạn có thể sửa lại.`)
          }
        } catch {
          // Goi y gia la buoc phu, loi o day khong can bao Poster - ho van dang viec binh
          // thuong voi ngan sach de trong ("thoa thuan") hoac tu nhap tay.
        }
      }
    } catch (error) {
      useToastStore.getState().pushToast('danger', error instanceof ApiError ? error.message : 'Không phân tích được ảnh, thử lại sau.')
    } finally {
      setAnalyzingImage(false)
    }
  }

  const handleSubmit = async () => {
    // Giu nguyen loi "addressText" bao tu AddressAutocomplete.onValidityChange (xem
    // handleAddressValidity) - khong ghi de mat trang thai "khong tim thay" dang co.
    const nextErrors: Record<string, string> = { addressText: errors.addressText }
    if (!title.trim()) nextErrors.title = 'Nhập tiêu đề công việc.'
    if (!description.trim()) nextErrors.description = 'Mô tả công việc cần làm.'
    if (!categoryId) nextErrors.categoryId = 'Chọn nhóm dịch vụ.'
    if (!suppliesStatus) nextErrors.suppliesStatus = 'Chọn tình trạng vật tư.'
    if (!nextErrors.addressText && !addressText.trim()) nextErrors.addressText = 'Chọn địa chỉ cần thực hiện công việc.'
    if (!nextErrors.addressText && (!locationLat.trim() || !locationLng.trim())) {
      nextErrors.addressText = 'Chưa xác định được toạ độ — chọn lại từ danh sách gợi ý hoặc chọn vị trí trên bản đồ.'
    }
    // Gio hen phai cach hien tai it nhat minLeadMinutes (2026-11-13, khop BE TaskScheduleGuard) - thay rang buoc cu
    // "phai tu ngay mai" de viec trong ngay van dang duoc neu con du thoi gian cho Tasker.
    const leadError = scheduleLeadError(scheduledDate, scheduledTime, minLeadMinutes)
    if (leadError) nextErrors.scheduledAt = leadError
    // Ngan sach van tuy chon - chi kiem bien do khi Poster co nhap (quyet dinh nguoi dung 2026-09-16).
    if (budget.trim()) {
      const budgetInThousand = Number(budget)
      if (Number.isNaN(budgetInThousand) || budgetInThousand < BUDGET_MIN_THOUSAND || budgetInThousand > BUDGET_MAX_THOUSAND) {
        nextErrors.budgetAmount = BUDGET_RANGE_MESSAGE
      }
    }
    setErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) {
      useToastStore.getState().pushToast('danger', 'Vui lòng điền đầy đủ thông tin bắt buộc.')
      return
    }

    setFormError('')
    setBusy(true)
    try {
      const created = await createTask({
        categoryId,
        title: title.trim(),
        description: description.trim(),
        addressText: addressText.trim(),
        lat: Number(locationLat),
        lng: Number(locationLng),
        locationType: locationType || undefined,
        arrivalNotes: arrivalNotes.trim() || undefined,
        suppliesStatus: suppliesStatus as SuppliesStatus,
        suppliesNote: suppliesStatus !== 'UNKNOWN' ? (suppliesNote.trim() || undefined) : undefined,
        // Nguoi dung go don vi nghin (vd "50") - nhan 1000 truoc khi gui, BE luu dong nguyen.
        budgetAmount: budget.trim() ? Number(budget) * 1000 : undefined,
        scheduledAt: buildScheduledAtIso(scheduledDate, scheduledTime),
        estimatedWorkersNeeded: DEFAULT_ESTIMATED_WORKERS_NEEDED,
        imageUrls: images.map((img) => img.publicUrl).filter((url): url is string => !!url),
      })
      useToastStore.getState().pushToast('success', 'Đăng việc thành công.')
      // Hoi Poster co muon xem Tasker gợi ý ngay khong (yeu cau nguoi dung) thay vi tu dong
      // dieu huong thang ve /viec-cua-toi - dialog hien qua createdTaskId, xem JSX cuoi file.
      setCreatedTaskId(created.id)
    } catch (error) {
      const fieldErrors = error instanceof ApiError && error.details && typeof error.details === 'object'
        ? error.details as Record<string, string>
        : null
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...fieldErrors }))
      } else {
        setFormError(error instanceof ApiError ? error.message : 'Không đăng được việc. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppShell navValue="post" title="Đăng việc" subtitle="Mô tả công việc cần làm, Tasker phù hợp sẽ ứng tuyển">
      <div className="tc-cols-content-rail" style={{ gap: 'var(--sp-6)', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
          {phoneVerified === false && (
            <Alert
              tone="warning"
              title="Cần xác minh số điện thoại"
              action={<Button size="sm" variant="secondary" icon="phone" onClick={() => navigate('/ho-so')}>Xác minh số điện thoại</Button>}
              style={{ border: 'var(--bw) solid var(--amber-700)' }}
            >
              Bạn cần xác minh số điện thoại trước khi đăng việc, để Tasker liên lạc được với bạn.
            </Alert>
          )}

        <Card padding="var(--sp-6)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
          {categoriesError && <Alert tone="danger" title="Không tải được dữ liệu">{categoriesError}</Alert>}
          {formError && <Alert tone="danger" title="Không đăng được việc">{formError}</Alert>}

          <Field label="Tiêu đề" required error={errors.title}>
            <Input
              maxLength={150}
              placeholder="Vd: Sửa vòi nước bị rỉ trong bếp"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
              error={!!errors.title}
            />
          </Field>

          <Field label="Mô tả chi tiết" required error={errors.description} hint="Càng chi tiết, Tasker càng dễ báo giá đúng">
            <Textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={busy}
              error={!!errors.description}
            />
          </Field>

          <Field label="Nhóm dịch vụ" required error={errors.categoryId}>
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={busy || !categories}
              error={!!errors.categoryId}
              options={[{ value: '', label: categories ? 'Chọn nhóm dịch vụ' : 'Đang tải…' },
                ...(categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            />
          </Field>

          <Field label="Ảnh minh hoạ công việc" hint={`Không bắt buộc — tối đa ${MAX_IMAGES} ảnh, bấm vào ảnh để phóng to`} error={errors.images}>
            <div className="flex gap-3 flex-wrap">
              {images.map((img) => (
                <div key={img.localId} style={{ width: 96 }}>
                  <div style={{ position: 'relative', width: 96, height: 96 }}>
                    <img
                      src={img.previewUrl}
                      alt=""
                      onClick={() => !img.uploading && lightbox.open(images.map((i) => i.previewUrl), images.indexOf(img))}
                      style={{
                        width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'var(--r-md)',
                        border: `var(--bw) solid ${img.error ? 'var(--danger)' : 'var(--border)'}`,
                        opacity: img.uploading ? 0.5 : 1,
                        cursor: img.uploading ? 'default' : 'zoom-in',
                      }}
                    />
                    <button
                      className="tc-press"
                      type="button"
                      onClick={() => handleRemoveImage(img.localId)}
                      disabled={busy}
                      aria-label="Bỏ ảnh này"
                      style={{
                        position: 'absolute', top: -8, right: -8, width: 24, height: 24, borderRadius: 'var(--r-pill)',
                        background: 'var(--surface-card)', border: 'var(--bw) solid var(--border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0,
                      }}
                    >
                      <Icon name="x" size={14} />
                    </button>
                    {img.uploading && (
                      <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--fs-xs)' }}>
                        Đang tải…
                      </span>
                    )}
                  </div>
                  {img.error && (
                    <span style={{ display: 'block', marginTop: 4, fontSize: 'var(--fs-xs)', color: 'var(--danger)', lineHeight: 1.3 }}>
                      {img.error} Ảnh này sẽ KHÔNG được đăng kèm việc — bấm x để bỏ hoặc thử lại.
                    </span>
                  )}
                </div>
              ))}

              {images.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                  className="tc-press flex flex-col items-center justify-center gap-1"
                  style={{
                    width: 96, height: 96, borderRadius: 'var(--r-md)', border: 'var(--bw) dashed var(--teal-300)',
                    background: 'var(--bg-section)', color: 'var(--teal-700)', cursor: 'pointer', padding: 0,
                  }}
                >
                  <Icon name="plus" size={20} />
                  <span style={{ fontSize: 'var(--fs-xs)' }}>Thêm ảnh</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2" style={{ marginTop: 'var(--sp-3)' }}>
              <Button
                variant="secondary"
                size="sm"
                icon={analyzingImage ? undefined : 'sparkles'}
                disabled={busy || analyzingImage || !images.some((img) => img.publicUrl && !img.uploading && !img.error)}
                onClick={() => void handleAnalyzeImage()}
                style={{ alignSelf: 'flex-start' }}
              >
                {analyzingImage ? (
                  <LatticeLoader status="working" label="Đang phân tích ảnh" showTimer />
                ) : (
                  'Điền tự động từ ảnh (AI)'
                )}
              </Button>
              {!images.some((img) => img.publicUrl && !img.uploading && !img.error) && !analyzingImage && (
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  Thêm ảnh để dùng gợi ý AI
                </span>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_IMAGE_TYPES.join(',')}
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) void handlePickImages(e.target.files)
                e.target.value = ''
              }}
            />
          </Field>

          <Field
            label="Ngân sách"
            hint="Nhập theo đơn vị nghìn đồng — vd nhập 50 nghĩa là 50.000 đ. Không bắt buộc, để trống hiển thị 'thoả thuận'; đã nhập thì phải trong khoảng 100.000 đ – 50.000.000 đ"
            error={errors.budgetAmount}
            style={{ width: '66.67%', minWidth: 'min(100%, 320px)' }}
          >
            <Input
              numeric inputMode="numeric"
              suffix={budget ? formatThousandVnd(budget) : 'nghìn đ'}
              value={budget}
              onChange={(e) => { setBudget(e.target.value.replace(/\D/g, '')); setErrors((prev) => ({ ...prev, budgetAmount: '' })) }}
              disabled={busy}
              error={!!errors.budgetAmount}
            />
            <QuickAmountChips value={budget} onChange={setBudget} disabled={busy} />
          </Field>

          <Field label="Tình trạng vật tư" required error={errors.suppliesStatus}>
            <Select
              value={suppliesStatus}
              onChange={(e) => setSuppliesStatus(e.target.value as SuppliesStatus | '')}
              disabled={busy}
              error={!!errors.suppliesStatus}
              options={[{ value: '', label: 'Chọn tình trạng vật tư' }, ...SUPPLIES_STATUS_OPTIONS]}
            />
          </Field>

          {(suppliesStatus === 'FULL' || suppliesStatus === 'PARTIAL') && (
            <Field label="Mô tả thêm (không bắt buộc)">
              <Textarea
                rows={3}
                placeholder="VD: đã có bồn cầu, thiếu gioăng và ống nối"
                value={suppliesNote}
                onChange={(e) => setSuppliesNote(e.target.value)}
                disabled={busy}
              />
            </Field>
          )}

          <Card tone="brand" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-baseline gap-2 flex-wrap">
              <strong style={{ fontSize: 'var(--fs-body)' }}>Nơi làm việc</strong>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Điền sẵn từ hồ sơ của bạn. Sửa ở đây chỉ áp dụng cho việc này.
              </span>
            </div>

            {savedAddresses.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="tc-label">Địa chỉ đã lưu</div>
                <div className="flex gap-2 flex-wrap">
                  {savedAddresses.map((address) => (
                    <div key={address.id} style={{ position: 'relative' }}>
                      <Chip selected={selectedSavedAddressId === address.id} onClick={() => applySavedAddress(address)}>
                        {address.label}
                      </Chip>
                      <button
                        className="tc-press"
                        type="button"
                        onClick={(e) => { e.stopPropagation(); void handleDeleteSavedAddress(address.id) }}
                        aria-label={`Xoá địa chỉ ${address.label}`}
                        style={{
                          position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 'var(--r-pill)',
                          background: 'var(--surface-card)', border: 'var(--bw) solid var(--border)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0,
                        }}
                      >
                        <Icon name="x" size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Field
              label="Địa điểm"
              required
              error={errors.addressText}
              hint="Gõ để tìm và chọn từ danh sách gợi ý, hoặc chọn vị trí trên bản đồ bên phải"
            >
              <AddressAutocomplete
                value={addressText}
                onSelectSuggestion={applySuggestion}
                onValidityChange={handleAddressValidity}
                disabled={busy}
              />
            </Field>

            <Field label="Loại địa điểm">
              <Select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value as LocationType | '')}
                disabled={busy}
                options={[{ value: '', label: 'Chưa chọn' }, ...LOCATION_TYPE_OPTIONS]}
              />
            </Field>

            <Field label="Lưu ý khi tới nơi" hint="Gửi kèm tin đăng để người nhận việc biết trước.">
              <Input
                value={arrivalNotes}
                maxLength={500}
                onChange={(e) => setArrivalNotes(e.target.value)}
                disabled={busy}
              />
            </Field>

            <div className="flex items-center gap-2 flex-wrap">
              {!showSaveAddressForm
                ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="bookmark-plus"
                      disabled={!addressText.trim() || !locationLat.trim() || !locationLng.trim() || savedAddresses.length >= MAX_SAVED_ADDRESSES}
                      onClick={() => setShowSaveAddressForm(true)}
                    >
                      Lưu địa chỉ này để dùng lại
                    </Button>
                  )
                : (
                    <>
                      <Input
                        placeholder="Tên gợi nhớ, vd Nhà, Công ty"
                        value={newAddressLabel}
                        onChange={(e) => setNewAddressLabel(e.target.value)}
                        maxLength={100}
                        disabled={savingAddress}
                        error={!!savedAddressError}
                        style={{ maxWidth: 220 }}
                      />
                      <Button variant="primary" size="sm" icon="check" disabled={savingAddress} onClick={() => void handleSaveCurrentAddress()}>
                        {savingAddress ? 'Đang lưu…' : 'Lưu'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={savingAddress}
                        onClick={() => { setShowSaveAddressForm(false); setNewAddressLabel(''); setSavedAddressError('') }}
                      >
                        Huỷ
                      </Button>
                    </>
                  )}
            </div>
            {!showSaveAddressForm && savedAddresses.length >= MAX_SAVED_ADDRESSES && (
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Đã lưu tối đa {MAX_SAVED_ADDRESSES} địa chỉ. Xoá bớt địa chỉ cũ để lưu địa chỉ mới.
              </span>
            )}
            {savedAddressError && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--danger)' }}>{savedAddressError}</span>}
          </Card>

          {/* Gio hen = gio Tasker CO MAT tai noi lam viec, khong phai gio xuat phat (quyet dinh nguoi dung 2026-11-04). */}
          <Field label="Thời gian mong muốn" hint={`Không bắt buộc · giờ Tasker có mặt tại nơi làm việc · cách hiện tại ít nhất ${formatLead(minLeadMinutes)}`} error={errors.scheduledAt}>
            <div className="flex items-center gap-2 flex-wrap">
              <Input
                type="date"
                min={todayDateString()}
                value={scheduledDate}
                onChange={(e) => { setScheduledDate(e.target.value); setErrors((prev) => ({ ...prev, scheduledAt: '' })) }}
                disabled={busy}
                error={!!errors.scheduledAt}
                style={{ maxWidth: 200 }}
              />
              <TimeSelect value={scheduledTime} onChange={setScheduledTime} disabled={busy || !scheduledDate} />
            </div>
          </Field>
          {/* Bao truoc viec gap (2026-11-15): gio hen da chon thuoc khoang gap thi viec se duoc gan nhan + bao Tasker. */}
          {isUrgentSchedule(buildScheduledAtIso(scheduledDate, scheduledTime), urgentWindowHours) && (
            <Alert tone="info" title="Việc cần làm gấp">{URGENT_SCHEDULE_NOTE}</Alert>
          )}

          <Checkbox
            checked={understandsEscrow}
            onChange={(e) => setUnderstandsEscrow(e.target.checked)}
            disabled={busy}
            label="Tôi hiểu cách tiền lưu trên hệ thống hoạt động"
            description="Sau khi bạn chọn Tasker, hai bên thanh toán theo cách bạn đã chọn (tiền mặt trực tiếp hoặc lưu tiền trên hệ thống). Nếu hai bên không thống nhất, hồ sơ chuyển sang khiếu nại."
          />

          <Button
            size="lg" icon="file-plus-2"
            disabled={busy || uploadingCount > 0 || !understandsEscrow || phoneVerified !== true}
            onClick={() => void handleSubmit()}
            style={{ alignSelf: 'flex-start' }}
          >
            {busy ? 'Đang đăng…' : 'Đăng việc'}
          </Button>
        </Card>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--sp-5)',
            position: 'sticky',
            top: 'var(--sp-5)',
            maxHeight: 'calc(100vh - var(--sp-5) * 2)',
            overflowY: 'auto',
            paddingRight: 'var(--sp-2)',
          }}
        >
          {(() => {
            // budget la don vi nghin dong - doi ve dong nguyen truoc khi tinh phi/hien thi.
            const budgetNumber = budget.trim() ? Number(budget) * 1000 : 0
            if (budgetNumber <= 0) {
              return (
                <Card tone="money" padding="var(--sp-5)">
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55 }}>
                    Nhập ngân sách để xem trước số tiền sẽ lưu trên hệ thống khi bạn chọn Tasker.
                  </p>
                </Card>
              )
            }
            const feeAmount = Math.round(budgetNumber * PLATFORM_FEE_RATE)
            const taskerReceives = budgetNumber - feeAmount
            return (
              <Card tone="money" padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
                <MoneyAmount value={budgetNumber} size="lg" tone="money" label="Sẽ lưu trên hệ thống khi bạn chọn Tasker" />
                <DataRow label="Phí nền tảng (8%)" value={formatVnd(feeAmount)} numeric />
                <DataRow label="Tasker nhận được" value={formatVnd(taskerReceives)} numeric strong />
                <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', lineHeight: 1.55, margin: 0 }}>
                  Không có phí đăng việc. Nếu bạn huỷ trước khi Tasker bắt đầu, tiền hoàn về nguyên vẹn.
                </p>
              </Card>
            )
          })()}

          <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="tc-label">Chọn vị trí trên bản đồ</div>
              <Button variant="ghost" size="sm" icon="locate-fixed" onClick={handleUseCurrentLocation} disabled={busy}>
                Dùng vị trí hiện tại
              </Button>
            </div>
            <LocationPickerMap
              lat={locationLat.trim() ? Number(locationLat) : null}
              lng={locationLng.trim() ? Number(locationLng) : null}
              resetSignal={locationResetSignal}
              onPick={(pickedLat, pickedLng) => void applyPickedLocation(pickedLat, pickedLng)}
            />
            <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
              Bấm vào bản đồ hoặc kéo ghim để chọn vị trí — hệ thống tự điền "Địa điểm", bạn sửa lại được nếu chưa đúng.
            </p>
            {geocoding && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Đang tra địa chỉ từ toạ độ…</span>}
            {geocodeError && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--danger)' }}>{geocodeError}</span>}
          </Card>
          <Alert tone="info" title="Việc của bạn hiển thị ngay">
            Công việc đăng xong hiển thị công khai cho Tasker ngay lập tức, không cần chờ duyệt.
          </Alert>
        </div>
      </div>

      {lightbox.viewerUrl && (
        <ImageLightbox
          url={lightbox.viewerUrl}
          zoom={lightbox.viewerZoom}
          rotation={lightbox.viewerRotation}
          onClose={lightbox.close}
          onZoomIn={lightbox.zoomIn}
          onZoomOut={lightbox.zoomOut}
          onRotate={lightbox.rotate}
          index={lightbox.index}
          total={lightbox.total}
          onNext={lightbox.next}
          onPrev={lightbox.prev}
          onGoTo={lightbox.goTo}
        />
      )}

      {createdTaskId && (
        <DialogViewport>
          <Dialog
            title="Đăng việc thành công"
            subtitle="Bạn có muốn xem ngay danh sách Tasker được AI gợi ý cho việc này không?"
            onClose={() => navigate('/viec-cua-toi')}
            style={{ maxWidth: 480 }}
          >
            <div className="flex flex-col gap-4">
              <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                AI đã có thể xếp hạng sẵn những Tasker phù hợp nhất (khoảng cách, giá, lịch rảnh)
                cho việc bạn vừa đăng — bạn có thể mời trực tiếp thay vì chờ Tasker tự ứng tuyển.
              </p>
              <div className="flex gap-2 flex-wrap">
                <Button icon="sparkles" onClick={() => navigate(`/goi-y-tasker/${createdTaskId}`)}>
                  Xem Tasker gợi ý ngay
                </Button>
                <Button variant="secondary" onClick={() => navigate('/viec-cua-toi')}>
                  Để sau, về Việc của tôi
                </Button>
              </div>
            </div>
          </Dialog>
        </DialogViewport>
      )}

      {clarifyQuestions && (
        <ClarifyAssistantDialog
          questions={clarifyQuestions}
          originalDescription={description}
          onClose={() => setClarifyQuestions(null)}
          onApply={(fullDescription) => {
            if (fullDescription) {
              setDescription(fullDescription)
              useToastStore.getState().pushToast('success', 'Đã bổ sung câu trả lời vào mô tả.')
            }
            setClarifyQuestions(null)
          }}
        />
      )}
    </AppShell>
  )
}

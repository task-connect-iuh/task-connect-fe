import { apiFetch } from './client.ts'
import type { ProposalStatus } from './chat.ts'
import type { LocationType } from './users.ts'

// Khop dung enum that cua backend, xem vn.taskconnect.task.api.TaskStatus (01-domain-glossary.md
// "Cong viec"). Dot nay (dang viec toi gian) chi tao Task o thang OPEN ngay - cac gia tri con
// lai giu du de khop CHECK constraint DB va khong phai sua lai khi dot sau them chuyen trang thai
// (sua/huy UC07, AI/Admin duyet PENDING_REVIEW).
// EXPIRED (V114, 2026-11-13): viec OPEN qua gio hen ma chua giao ai thi tu het han (xem TaskExpiryService).
export type TaskStatus = 'PENDING_REVIEW' | 'OPEN' | 'ASSIGNED' | 'COMPLETED' | 'CLOSED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED'

// Khop dung vn.taskconnect.task.api.SuppliesStatus - bat buoc chon luc dang viec, khong co gia
// tri mac dinh o FE (xem PostTaskPage.tsx).
export type SuppliesStatus = 'FULL' | 'PARTIAL' | 'UNKNOWN'

export interface CreateTaskPayload {
  categoryId: string
  title: string
  description: string
  // Dia diem CAN THUC HIEN cong viec - doc lap voi addressText/locationLat/locationLng cua
  // ho so (user_profiles). Poster nhap rieng moi lan dang viec, khong tu lay tu ho so.
  addressText: string
  lat: number
  lng: number
  // Loai dia diem + luu y khi toi noi - FE dien san tu ho so Poster luc mo form (xem
  // PostTaskPage.tsx), nguoi dung sua duoc rieng cho cong viec nay, khong bat buoc.
  locationType?: LocationType
  arrivalNotes?: string
  // Tinh trang vat tu - bat buoc chon. suppliesNote LUON tuy chon du suppliesStatus la gia tri
  // nao, FE chi hien o khi FULL/PARTIAL (xem PostTaskPage.tsx).
  suppliesStatus: SuppliesStatus
  suppliesNote?: string
  budgetAmount?: number
  // ISO datetime (tu <input type="datetime-local">) - tuy chon, de trong hien thi "thoa thuan".
  scheduledAt?: string
  estimatedWorkersNeeded?: number
  // 0-5 URL cong khai, xin tung URL rieng qua createTaskImageUploadUrl truoc khi submit.
  imageUrls?: string[]
}

export interface TaskResponse {
  id: string
  posterId: string
  categoryId: string
  categoryName: string
  title: string
  description: string
  addressText: string
  lat: number
  lng: number
  locationType: LocationType | null
  arrivalNotes: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote: string | null
  budgetAmount: number | null
  scheduledAt: string | null
  estimatedWorkersNeeded: number
  status: TaskStatus
  // Ly do admin tu choi - chi co gia tri khi status === 'REJECTED' (xem TaskResponse.java).
  rejectionReason: string | null
  // Ly do Poster tu huy - chi co gia tri khi status === 'CANCELLED' (xem TaskResponse.java).
  cancelReason: string | null
  imageUrls: string[]
  createdAt: string
  updatedAt: string
  // So don ung tuyen dang PENDING (cho Poster xac nhan/tu choi) - dung de loc tab "Can xu ly" o MyTasksPage.
  pendingApplicantCount: number
  // So don dang INQUIRING (hoi them, chua chinh thuc ung tuyen) - dung o the danh sach "Viec cua
  // toi" (2026-10-06, yeu cau nguoi dung) de hien "X ung tuyen · Y hoi them" khi task con OPEN.
  inquiringApplicantCount: number
  // Ngan sach (Tang 2, UC07) co dang bi khoa hay khong - true khi con BAT KY don
  // PENDING/INQUIRING/INVITED/TIME_CHANGED_NEEDS_RECONFIRM nao, RONG hon pendingApplicantCount
  // (chi dem PENDING) - dung o EditTaskDialog.tsx, yeu cau nguoi dung 2026-09-30.
  budgetLocked: boolean
  // Vat tu (suppliesStatus/suppliesNote, Tang 2, UC07) co dang bi khoa hay khong - HEP hon
  // budgetLocked, CHI true khi co don PENDING/TIME_CHANGED_NEEDS_RECONFIRM - INQUIRING/INVITED
  // khong khoa vat tu (yeu cau nguoi dung 2026-09-30, vong 2).
  suppliesLocked: boolean
  // Id don ung tuyen da duoc chon o UC11 cho task nay, null neu chua ASSIGNED - them 2026-10-02
  // de TaskDetailDialog goi duoc getExtraCostSummary() cho dung application.
  winningApplicationId: string | null
  // Task ASSIGNED nay co dang can Poster xu ly hay khong (2026-10-06) - true khi Tasker da bao
  // xong (cho xac nhan hoan tat) hoac co chi phi phat sinh dang cho duyet. LUON false neu task
  // chua ASSIGNED - dung o MyTasksPage.tsx de 1 task co the nam dong thoi o ca tab "Da giao" lan
  // "Can ban xu ly".
  needsPosterAction: boolean
  // "Chi phi da chot" (2026-10-06, yeu cau nguoi dung) = gia chot luc "Chon nguoi nay" + tong chi
  // phi phat sinh da duyet - null neu task chua ASSIGNED (chua co booking), FE fallback ve
  // budgetAmount/"Thoa thuan" trong truong hop do.
  finalAmount: number | null
  // Ten hien thi cua Tasker da duoc chon o UC11 cho task nay (2026-10-06, yeu cau nguoi dung) -
  // dung o the danh sach "Viec cua toi" de hien "ai da nhan viec nay" thay cho so luong ung vien
  // khi task da ASSIGNED. null neu task chua ASSIGNED hoac Tasker chua tung tao ho so.
  taskerName: string | null
  // Tom tat anh huong cua lan Poster doi "Thoi gian mong muon" gan nhat con hieu luc (2026-10-06,
  // yeu cau nguoi dung) - null neu task chua tung bi doi gio, HOAC khong con ai dang
  // TIME_CHANGED_NEEDS_RECONFIRM nua (xem Javadoc TimeChangeSummaryResponse.java - chi hien sau
  // khi da co ung vien o trang thai cho xac nhan lai). Dung o header khoi "Ung vien" TaskDetailPage.tsx.
  timeChangeSummary: TimeChangeSummaryResponse | null
  // So don ung tuyen "moi" (createdAt sau moc Poster xem gan nhat cho task nay, 2026-10-10, yeu
  // cau nguoi dung) - dung o the cong viec trong "Viec cua toi" (TaskRow.tsx) de bao hieu ngay
  // tren danh sach, khong doi mo vao chi tiet moi thay co ung vien moi. Xem Javadoc
  // TaskResponse.newApplicantCount (BE).
  newApplicantCount: number
  // Poster da TUNG bam vao mo trang chi tiet cong viec nay chua (2026-10-10, yeu cau nguoi dung) -
  // true ngay sau lan dau mo trang chi tiet, khong bao gio tro lai false. false cho task vua tao.
  // Dung o the cong viec trong "Viec cua toi" (TaskRow.tsx) de in dam + cham dau dong thong bao
  // "can xu ly" khi false, chu thuong khi true - xem Javadoc TaskResponse.posterHasViewed (BE).
  posterHasViewed: boolean
  // So don dang co 1 de xuat gia PROPOSED do CHINH TASKER tao, Poster chua Dong y/Tu choi
  // (2026-10-13, yeu cau nguoi dung) - cung dieu kien voi pendingApplicantCount (chi tinh khi
  // task con OPEN o BE). Dung o the cong viec trong "Viec cua toi" (TaskRow.tsx) de gop vao dong
  // thong bao "can xu ly" cung pendingApplicantCount - xem Javadoc TaskResponse.java ben BE.
  pendingPriceProposalCount: number
  // 3 ly do CU THE tao nen needsPosterAction (2026-10-27, yeu cau nguoi dung: the viec ghi ro dang
  // cho Poster lam gi) - Tasker da bao xong cho nghiem thu / tong tien cac batch chi phi phat sinh
  // dang cho duyet (null neu khong co) / gio lam viec moi do TASKER de xuat chua tra loi (null neu
  // khong co). Luon false/null neu task chua ASSIGNED - xem Javadoc TaskResponse.java ben BE.
  awaitingCompletionConfirm: boolean
  pendingExtraCostTotal: number | null
  pendingRescheduleProposedTime: string | null
  // Ngay tien that (2026-10-28, khoi Thong ke o Tong quan): luc tam giu / luc giai ngan - null khi chua co booking / chua giai ngan. Khop BookingSummary.heldAt/releasedAt (BE).
  escrowHeldAt: string | null
  escrowReleasedAt: string | null
  // Viec gap (2026-11-15, V115): tu suy ra tu gio hen luc dang/sua gio, chi la nhan - phi y nhu viec thuong.
  urgent: boolean
}

// Khop vn.taskconnect.task.dto.response.TimeChangeSummaryResponse.java.
export interface TimeChangeSummaryResponse {
  changedAt: string
  fromScheduledAt: string | null
  toScheduledAt: string | null
  waitingCount: number
  reconfirmedCount: number
  withdrawnCount: number
}

// Phuong thuc thanh toan Poster chon luc UC11 "Chon nguoi nay" (quyet dinh nguoi dung
// 2026-10-02) - khop vn.taskconnect.booking.api.PaymentMethod. FULL_ESCROW giu 100% qua he
// thong; FEE_ONLY_ESCROW chi giu 8% phi nen tang, 92% con lai hai ben tu thanh toan ngoai he
// thong, he thong khong quan ly.
export type PaymentMethod = 'FULL_ESCROW' | 'FEE_ONLY_ESCROW'

// Khop dung vn.taskconnect.booking.api.BookingStatus. Sua lai 2026-10-14 (Checkpoint 10) - ghi
// chu CU o day da SAI so voi backend that: PENDING_ESCROW KHONG con la gia tri "chet" nua, tich
// hop PayOS that (addendum 00-architecture.md) da hoi sinh no lam trang thai cho Poster thanh
// toan that qua checkoutUrl (xem ConfirmApplicationResponse.checkoutUrl ben duoi) - booking CHUA
// CONFIRMED ngay khi confirmApplication() tra ve nua. CANCELLED cung da them (PENDING_ESCROW het
// han thanh toan -> CANCELLED, xem PaymentEscrowExpiryJob/BookingFacade.cancelEscrowFailed() phia
// backend) - truoc day FE chua biet, khien khong co man hinh nao xu ly 2 truong hop nay (xem
// ThanhToanTamGiuPage.tsx, man moi bu lai khoang trong nay).
export type BookingStatus =
  | 'PENDING_ESCROW'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'MOVING'
  | 'ARRIVED'
  | 'WORKING'
  | 'AWAITING_CONFIRMATION'
  | 'COMPLETED'
  // Them 2026-11-09 (rework "lam lai, khong hoan tien") - COMPLETED co the quay lai IN_REWORK
  // toi da 1 lan (xem Booking.startRework() ben BE); REWORK_FAILED chi xay ra khi Tasker khong
  // nop gi truoc reworkDueAt VA complaint co requestedAmount > 0 (auto-refund, khong qua Admin).
  | 'IN_REWORK'
  | 'REWORK_FAILED'

// Khop dung vn.taskconnect.payment.api.EscrowHoldStatus. Them 2026-11-14 (bao cao nguoi dung):
// bookingStatus = 'CANCELLED' MOT MINH khong du de biet nguoi dung co bi tru tien hay khong -
// FAILED la "het han chuyen khoan, chua bao gio co tien vao" con REFUNDED la "da tra tien that,
// Poster huy lich hen, tien dang duoc hoan ve". FE truoc day noi "Ban chua bi tru tien" cho ca 2.
export type EscrowHoldStatus = 'PENDING' | 'HELD' | 'RELEASED' | 'REFUNDED' | 'FAILED'

// Khop dung vn.taskconnect.booking.api.CancellationReason (V152, 2026-12-17). Chi khac null khi
// bookingStatus = 'CANCELLED', phan biet 4 ly do huy de FE hien dung noi dung the "Booking da
// huy" thay vi gop chung mot cau chung chung.
export type CancellationReason =
  | 'ESCROW_PAYMENT_EXPIRED'
  | 'POSTER_CANCELLED'
  | 'TASKER_NO_SHOW'
  | 'TASKER_CANCELLED_MID_JOB'

export interface TaskImageUploadUrlResponse {
  uploadUrl: string
  publicUrl: string
  expiresAt: string
}

/** Dang mot cong viec moi - chi tai khoan mang role TASK_POSTER goi duoc (403 o BE neu khong dung role). */
export function createTask(payload: CreateTaskPayload) {
  return apiFetch<TaskResponse>('/tasks', { method: 'POST', body: payload })
}

/** Danh sach cong viec da dang cua chinh Poster dang dang nhap. */
export function getMyTasks() {
  return apiFetch<TaskResponse[]>('/tasks/mine')
}

/** Chi tiet 1 cong viec - dot nay chi chu task xem duoc (chua co man xem cong khai cho Tasker). */
export function getTask(taskId: string) {
  return apiFetch<TaskResponse>(`/tasks/${taskId}`)
}

// Chi 6 truong sua duoc cua UC07 (khop UpdateTaskRequest.java) - GHI DE TOAN BO, undefined/null
// nghia la "xoa gia tri" (vd budgetAmount = undefined la "thoa thuan"). Luon gui du 6 truong ke
// ca cac truong Tang 2 dang bi disable tren form - BE tu so sanh gia tri de biet field nao THAT
// SU doi (xem Javadoc TaskService.updateTask), khong dua vao viec field co mat trong payload.
export interface UpdateTaskPayload {
  locationType?: LocationType | null
  arrivalNotes?: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote?: string | null
  budgetAmount?: number | null
  scheduledAt?: string | null
}

/**
 * Poster sua mot cong viec da dang (UC07) - chi khi task con OPEN/PENDING_REVIEW. Ngan
 * sach/vat tu bi khoa (409 FIELD_LOCKED_HAS_APPLICANTS) khi dang co >=1 ung vien PENDING va
 * field do THAT SU doi gia tri - xem EditTaskDialog.tsx cho nhanh xu ly loi nay.
 */
export function updateTask(taskId: string, payload: UpdateTaskPayload) {
  return apiFetch<TaskResponse>(`/tasks/${taskId}`, { method: 'PATCH', body: payload })
}

/** Poster tu huy cong viec cua chinh minh (UC07) - tu do khi con OPEN/PENDING_REVIEW, khong phan biet co ung vien hay khong. Ly do huy bat buoc phai co. */
export function cancelTask(taskId: string, cancelReason: string) {
  return apiFetch<void>(`/tasks/${taskId}/cancel`, { method: 'PATCH', body: { cancelReason } })
}

/** Xin presigned PUT URL rieng tu de tu tai 1 anh minh hoa cong viec len S3, cung mau avatar/KYC/chung chi. */
export function createTaskImageUploadUrl(contentType: string) {
  return apiFetch<TaskImageUploadUrlResponse>('/tasks/images-upload-url', {
    method: 'POST',
    body: { contentType },
  })
}

// Khop ClarifyingQuestionResponse.java - 1 cau hoi lam ro AI sinh khi anh chi cho thay trieu
// chung be mat, khong du de xac dinh category (xem TaskImageSuggestionResponse.clarifyingQuestions).
export interface ClarifyingQuestionResponse {
  key: string
  text: string
  placeholder: string
}

// Khop TaskImageSuggestionResponse.java - goi y dien form (tieu de/mo ta/danh muc) tu 1 anh
// minh hoa DA TAI LEN S3 (co publicUrl). available=false nghia la AI het quota/loi mang, cac
// truong con lai deu rong - FE hien thong bao va de Poster tu dien tay, KHONG chan dang viec.
// Khong goi y gia/lich ranh - anh khong the hien hai thu nay (quyet dinh da chot voi nguoi dung).
// clarifyingQuestions khac rong khi mo ta AI vua dien CON CHUNG CHUNG (chua neu ro 1 su co cu
// the) - DOC LAP voi suggestedCategoryId (xem Javadoc TaskImageSuggestionResponse.java). FE hien
// modal "Hoi them" (ClarifyAssistantDialog.tsx) bat ke suggestedCategoryId co gia tri hay khong.
export interface TaskImageSuggestionResponse {
  available: boolean
  title: string | null
  description: string | null
  suggestedCategoryId: string | null
  suggestedCategoryConfidence: number
  clarifyingQuestions: ClarifyingQuestionResponse[]
}

/** Goi y dien form tu 1 anh da tai len S3 (dung publicUrl vua nhan tu createTaskImageUploadUrl). */
export function analyzeTaskImage(imageUrl: string) {
  return apiFetch<TaskImageSuggestionResponse>('/tasks/analyze-image', {
    method: 'POST',
    body: { imageUrl },
  })
}

// Khop TaskPriceSuggestionResponse.java - goi y muc gia dua tren cac task TUONG TU da chot gia
// trong qua khu, cung category (khong dam phan/quyet dinh thay Poster, chi la diem khoi dau).
// available=false nghia la chua du du lieu tuong tu hoac AI loi/het quota - FE giu nguyen o
// Ngan sach nhu cu ("thoa thuan"), KHONG bao loi, KHONG chan dang viec.
export interface TaskPriceSuggestionResponse {
  available: boolean
  suggestedAmount: number | null
  sampleSize: number
}

/** Goi y muc gia dua tren title/description/categoryId HIEN TAI tren form (tu AI dien tu anh hoac tu go tay). */
export function suggestTaskPrice(categoryId: string, title: string, description: string) {
  return apiFetch<TaskPriceSuggestionResponse>('/tasks/suggest-price', {
    method: 'POST',
    body: { categoryId, title, description },
  })
}

// Khop AnsweredQuestionRequest.java - 1 cau hoi lam ro da duoc Poster tra loi, gui kem khi goi
// refineClarifyingAnswers (chi gui cau DA tra loi, da loc cau de trong o FE).
export interface AnsweredQuestion {
  questionText: string
  answer: string
}

// Khop RefineClarifyingAnswersResponse.java - mo ta da duoc AI gop + viet lai tu mo ta hien tai
// + cac cau tra loi trong modal "Hoi them". available=false nghia la AI het quota/loi mang - FE
// tu fallback ve cach ghep tho "{questionText}: {answer}." (xem ClarifyAssistantDialog.tsx).
export interface RefineClarifyingAnswersResponse {
  available: boolean
  refinedDescription: string | null
}

/** Gop mo ta hien tai + cac cau tra loi trong modal "Hoi them" thanh 1 doan mo ta AI viet lai. */
export function refineClarifyingAnswers(originalDescription: string, answers: AnsweredQuestion[]) {
  return apiFetch<RefineClarifyingAnswersResponse>('/tasks/refine-description', {
    method: 'POST',
    body: { originalDescription, answers },
  })
}

// --- UC10 (Tasker tim/ung tuyen viec) + UC11 (Poster xac nhan) + UC09/UC16 (loi moi truc
// tiep, hoi them, thuong luong gia qua Chat - xem task-connect-claude/docs/PROGRESS-CHAT-MODULE.md).
// Khop dung TaskApplicationStatus/TaskFeedItemResponse/TaskApplicationResponse/MyApplicationResponse
// o BE - da mo rong tu 4 len 10 gia tri o Round B0-B6 cua module Chat.

// Khop dung vn.taskconnect.task.api.TaskApplicationStatus - 13 gia tri (ACCEPTED/NEEDS_RECONFIRM
// la gia tri CU giu tuong thich nguoc, ACCEPTED van con dung lam nhan rieng cho nut "Tu choi"
// thu cong (khac REJECTED_AUTO cua UC11 he thong tu dong tu choi), NEEDS_RECONFIRM khong con
// code path nao set nua - xem Javadoc TaskApplicationStatus.java). CANCELLED/
// TIME_CHANGED_NEEDS_RECONFIRM them cho UC07 (Poster huy/sua viec da dang).
// INVITE_REVOKED them 2026-11-16 (hop nhat luong "Poster moi Tasker" ve module Task) - Poster tu
// thu hoi loi moi Tasker chua phan hoi. KHAC INVITE_EXPIRED (tien trinh nen quet het han) va KHAC
// DECLINED (Tasker tu choi, chan moi lai vinh vien): INVITE_REVOKED KHONG nam trong
// BLOCKING_APPLICATION_STATUSES ben BE nen Poster van moi lai duoc chinh nguoi do sau nay.
export type TaskApplicationStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'NEEDS_RECONFIRM'
  | 'INQUIRING'
  | 'INVITED'
  | 'WITHDRAWN'
  | 'REJECTED_AUTO'
  | 'DECLINED'
  | 'INVITE_EXPIRED'
  | 'INVITE_REVOKED'
  | 'CANCELLED'
  | 'TIME_CHANGED_NEEDS_RECONFIRM'

// Khop dung vn.taskconnect.task.api.TaskEditableField - 6 truong Poster sua duoc sau khi da
// dang viec (UC07). title/description/anh/addressText/lat/lng/categoryId/estimatedWorkersNeeded
// khoa cung vinh vien, KHONG nam trong danh sach nay.
export type TaskEditableField =
  | 'LOCATION_TYPE'
  | 'ARRIVAL_NOTES'
  | 'BUDGET_AMOUNT'
  | 'SUPPLIES_STATUS'
  | 'SUPPLIES_NOTE'
  | 'SCHEDULED_AT'

// Ma loi BE (ErrorCode.FIELD_LOCKED_HAS_APPLICANTS) cho tinh huong dua hiem: field Tang 2 dang
// disable tren form nhung van bi khoa (co PENDING moi phat sinh giua luc mo form va luc bam Luu,
// hoac 2 tab cung mo). EditTaskDialog.tsx bat rieng ma nay de giu nguyen input Poster vua nhap
// thay vi bao loi chung chung.
export const FIELD_LOCKED_ERROR_CODE = 'TSK-409-FIELD_LOCKED_HAS_APPLICANTS'

// Khop dung vn.taskconnect.task.api.TaskApplicationInitiator.
export type TaskApplicationInitiator = 'TASKER' | 'POSTER'

// Khong co diem uy tin/so luot danh gia Poster (module Review chua ton tai) - truong nay
// backend khong tra, KHONG tu bia o day. distanceKm them vao (2026-10-15, yeu cau nguoi dung) -
// khoang cach haversine giua toa do ho so Tasker dang goi va toa do cong viec, null neu Tasker
// chua khai bao toa do - khac OQ-02 (docs/OPEN-QUESTIONS.md, chi ve ban kinh loc/sap xep mac
// dinh cho UC09), hien thi khoang cach khong can ban kinh do.
export interface TaskFeedItemResponse {
  id: string
  categoryId: string
  categoryName: string
  title: string
  description: string
  addressText: string
  lat: number
  lng: number
  locationType: LocationType | null
  arrivalNotes: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote: string | null
  budgetAmount: number | null
  scheduledAt: string | null
  imageUrls: string[]
  posterId: string
  posterName: string | null
  posterAvatarUrl: string | null
  createdAt: string
  distanceKm: number | null
  // Viec gap (2026-11-15, V115) - xem TaskResponse.urgent; feed uu tien viec gap len dau.
  urgent: boolean
}

// proposedPrice/priceReason them 2026-09-30 (yeu cau nguoi dung) cho lua chon "De nghi mot muc
// khac" o form ung tuyen - neu gui proposedPrice thi priceReason BAT BUOC (BE bao
// TSK-400-PRICE_REASON_REQUIRED neu thieu). Ca 2 di qua kenh chat nhu 1 PRICE_PROPOSAL binh
// thuong, khong luu thang vao don (giong het proposedPrice cua InviteTaskerPayload).
export interface ApplyToTaskPayload {
  message?: string
  proposedPrice?: number
  priceReason?: string
}

export interface TaskApplicationResponse {
  id: string
  taskerId: string
  taskerName: string | null
  taskerAvatarUrl: string | null
  proposedArrivalText: string | null
  message: string | null
  status: TaskApplicationStatus
  // initiatedBy/expiresAt them tu Round B5 (chong spam loi moi UC09) - expiresAt chi co gia
  // tri khi status=INVITED va Tasker chua phan hoi gi trong kenh chat.
  initiatedBy: TaskApplicationInitiator
  expiresAt: string | null
  createdAt: string
  respondedAt: string | null
  // agreedPriceAmount/pendingProposalAmount them cho man "Ung vien & chot gia" (Round F2) - ca
  // 2 co the null (chua tung co de xuat nao/khong co de xuat nao dang cho). Doc trong lich su
  // chat, KHONG phai field luu thang tren don ung tuyen.
  agreedPriceAmount: number | null
  pendingProposalAmount: number | null
  // pendingProposalProposedBy them cho man "Ung vien & chot gia" - chi khac null khi
  // pendingProposalAmount khac null, cho biet Tasker hay Poster la nguoi de xuat de doi
  // nhan/thong bao cho dung chieu. Dong y/Tu choi de xuat van chi lam duoc trong khung chat.
  pendingProposalProposedBy: TaskApplicationInitiator | null
  // Don UNG VIEN THANG cua UC11 "Chon nguoi nay" GIU NGUYEN status=PENDING (khong chuyen
  // ACCEPTED) - hasBooking (tu BookingFacade.findByApplicationId ben BE) moi la tin hieu dung
  // "da duoc chon", dung de an nut Chon nguoi nay/Tu choi va doi badge trang thai.
  hasBooking: boolean
  // null khi hasBooking=false, nguoc lai la trang thai THAT cua booking (2026-10-05) - dung de
  // PostAssignmentFlow.tsx biet dang o buoc nao khi tai lai trang, khong phai tu bia state cuc bo.
  bookingStatus: BookingStatus | null
  // Han chot that cua escrow hold (bao cao nguoi dung) - chi khac null khi bookingStatus =
  // PENDING_ESCROW. THAY cho cach cu uoc luong tu respondedAt + system param (sai vi UC11 "Chon
  // nguoi nay" khong doi respondedAt, xem ThanhToanTamGiuPage.tsx) - dung field nay truc tiep de
  // dem nguoc.
  escrowExpiresAt: string | null
  // Trang thai THAT cua escrow hold (them 2026-11-14, bao cao nguoi dung) - chi khac null khi
  // bookingStatus la PENDING_ESCROW hoac CANCELLED, va luon null voi FEE_ONLY_ESCROW (luong tra
  // tien mat khong co hold). Bat buoc phai co de phan biet 2 loai CANCELLED: FAILED (het han
  // thanh toan, Poster KHONG bi tru dong nao) vs REFUNDED (da tra tien, dang duoc hoan ve).
  escrowStatus: EscrowHoldStatus | null
  // Lich su cac moc dang chu y cua don nay (2026-10-06, yeu cau nguoi dung) - theo thu tu thoi
  // gian tang dan, dung de suy ra banner thong bao nao dang hien tren the ung vien, xem
  // deriveApplicantBanner() o TaskCandidatesPage.tsx.
  events: TaskApplicationEventResponse[]
  // bookingId them (module Khieu nai) - null khi hasBooking=false, nguoc lai la id that cua
  // booking, dung de goi fileComplaint() tu TaskDetailPage.tsx (Poster truoc gio chi co
  // hasBooking/bookingStatus, khong co id that de goi API khieu nai).
  bookingId: string | null
  // Moc "Xac nhan hoan tat" that cua booking - dung de dem nguoc 72h cua so mo khieu nai, null
  // khi bookingStatus != COMPLETED.
  bookingCompletedAt: string | null
  // paymentMethod them (module Khieu nai) - lay tu BookingSummary.paymentMethod ben BE, null khi
  // hasBooking=false. Dung de KhieuNaiDetailPage.tsx/KhieuNaiMoiPage.tsx tinh dung ty le chia
  // hoan tien (92/8 cho FULL_ESCROW, Tasker tra lai toan bo cho FEE_ONLY_ESCROW).
  paymentMethod: PaymentMethod | null
  // Them 2026-11-09 (rework "lam lai, khong hoan tien") - cung nguon du lieu voi
  // BookingSummary.reworkDueAt/reworkSubmittedAt/reworkReviewDueAt/reworkCount, null/0 khi
  // hasBooking=false hoac booking chua tung vao IN_REWORK.
  reworkDueAt: string | null
  reworkSubmittedAt: string | null
  reworkReviewDueAt: string | null
  reworkCount: number
  // refundCompletedAt them (vang loi hoan tien khi Poster huy booking, 2026-11-26) - khac null
  // khi escrowStatus=REFUNDED VA EscrowRefundPayoutJob da doi chieu PayOS xac nhan chi tien hoan
  // xong. Truoc day FE chi biet "dang hoan tien" vo thoi han vi BE chua doi chieu lai ket qua.
  refundCompletedAt: string | null
  // cancellationReason them (V152, 2026-12-17) - chi khac null khi bookingStatus = 'CANCELLED'.
  // Phan biet 4 ly do huy (ESCROW_PAYMENT_EXPIRED/POSTER_CANCELLED/TASKER_NO_SHOW/
  // TASKER_CANCELLED_MID_JOB) de hien dung noi dung the "Booking da huy".
  cancellationReason: CancellationReason | null
}

// Khop vn.taskconnect.task.api.TaskApplicationEventType.java.
export type TaskApplicationEventType = 'CREATED' | 'WITHDRAWN' | 'TIME_RECONFIRMED' | 'PRICE_PROPOSAL_ACCEPTED'

// Khop vn.taskconnect.task.dto.response.TaskApplicationEventResponse.java. causedByTimeChange chi
// khac false voi WITHDRAWN/TIME_RECONFIRMED (event do xay ra sau 1 lan Poster doi scheduledAt).
// isNewSinceLastView chi co y nghia voi CREATED/WITHDRAWN - 2 loai "thoang qua", bien mat sau khi
// Poster roi va quay lai trang (xem markApplicantsViewed ben duoi); TIME_RECONFIRMED/
// PRICE_PROPOSAL_ACCEPTED luon false, 2 loai do hien lien tuc toi khi bi thay the boi 1 event
// moi hon.
export interface TaskApplicationEventResponse {
  type: TaskApplicationEventType
  occurredAt: string
  amount: number | null
  actor: TaskApplicationInitiator | null
  causedByTimeChange: boolean
  isNewSinceLastView: boolean
}

/** Ket qua UC11 "Chon nguoi nay" - dung cho POST .../confirm. Khop dung ConfirmApplicationResponse.java. */
export interface ConfirmApplicationResponse {
  application: TaskApplicationResponse
  bookingId: string
  feeBaseAmount: number
  // paymentMethod/escrowHeldAmount them 2026-10-02 - so tien SE PHAI giu theo phuong thuc Poster
  // vua chon, khac feeBaseAmount khi paymentMethod = FEE_ONLY_ESCROW. Tu tich hop PayOS that,
  // escrowHeldAmount la MUC TIEU can giu (booking con PENDING_ESCROW luc nhan response nay),
  // KHONG phai da giu duoc - xem checkoutUrl.
  paymentMethod: PaymentMethod
  escrowHeldAmount: number
  platformFee: number
  payoutEstimate: number
  // Them 2026-10-14 (Checkpoint 10) - link PayOS that de Poster thanh toan, controller gan vao
  // SAU khi goi BookingFacade.requestEscrowCheckoutLink() (xem Javadoc ConfirmApplicationResponse
  // phia backend). FE PHAI dieu huong Poster sang ThanhToanTamGiuPage voi link nay ngay sau khi
  // confirmApplication() thanh cong - truoc day FE bo qua field nay hoan toan (chi toast "da chon"
  // roi refresh), khien Poster khong biet can thanh toan.
  checkoutUrl: string | null
}

export interface MyApplicationResponse {
  applicationId: string
  status: TaskApplicationStatus
  initiatedBy: TaskApplicationInitiator
  expiresAt: string | null
  proposedArrivalText: string | null
  message: string | null
  createdAt: string
  respondedAt: string | null
  taskId: string
  taskTitle: string
  taskDescription: string
  taskAddressText: string
  taskLat: number
  taskLng: number
  taskLocationType: LocationType | null
  taskArrivalNotes: string | null
  taskSuppliesStatus: SuppliesStatus
  taskSuppliesNote: string | null
  taskBudgetAmount: number | null
  taskScheduledAt: string | null
  taskStatus: TaskStatus
  categoryId: string
  categoryName: string
  posterName: string | null
  // Ma tai khoan Poster - de Tasker bam avatar mo ho so cong khai cua Poster.
  posterId: string
  taskImageUrls: string[]
  // Gia THAT da chot qua chat (doc trong task_price_history ben BE, khong phai field luu thang
  // tren don ung tuyen) - null neu chua co de xuat nao duoc Dong y, dung fallback taskBudgetAmount.
  agreedPriceAmount: number | null
  // Don UNG VIEN THANG cua UC11 "Chon nguoi nay" GIU NGUYEN status=PENDING (khong chuyen
  // ACCEPTED) - hasBooking (tu BookingFacade.findByApplicationId ben BE) moi la tin hieu dung
  // "da duoc chon", dung de xep tab "Da nhan" thay vi dua vao status.
  hasBooking: boolean
  // null khi hasBooking=false, nguoc lai la trang thai THAT cua booking (2026-10-05) - dung de
  // PostAssignmentFlow.tsx biet dang o buoc nao khi tai lai trang, khong phai tu bia state cuc bo.
  bookingStatus: BookingStatus | null
  // Gio lam viec TRUOC lan Poster doi gio gan nhat - CHI co gia tri khi status =
  // TIME_CHANGED_NEEDS_RECONFIRM (xem Javadoc MyApplicationResponse.java ben BE), null moi
  // truong hop khac. Dung de hien "Gio cu" vs "Gio moi" o the can xac nhan lai (2026-10-12).
  previousScheduledAt: string | null
  // pendingProposalAmount/pendingProposalProposedBy them (2026-10-12, yeu cau nguoi dung) - cung
  // nguon du lieu voi TaskApplicationResponse.pendingProposalAmount/pendingProposalProposedBy
  // ben phia Poster. Khac null khi dang co 1 de xuat gia PROPOSED chua Dong y/Tu choi/Thu hoi;
  // pendingProposalProposedBy=POSTER dung de hien banner "Nguoi dang vua de xuat gia" o the
  // "Viec cua toi" (ApplicationRow). Dong y/Tu choi de xuat van CHI lam duoc trong khung chat
  // (PriceProposalCard.tsx) - banner nay chi dieu huong sang do, khong goi accept/reject thang.
  pendingProposalAmount: number | null
  pendingProposalProposedBy: TaskApplicationInitiator | null
  // timeChangedAt/pendingProposalAt them (2026-10-13, yeu cau nguoi dung) - thoi diem THAT xay
  // ra cua lan doi gio/de xuat gia gan nhat, cung dieu kien null voi previousScheduledAt/
  // pendingProposalAmount tuong ung (xem Javadoc MyApplicationResponse.java ben BE). Dung de gop
  // 2 banner thanh 1 the duy nhat tren ApplicationRow, sap xep theo thu tu xay ra truoc-sau.
  timeChangedAt: string | null
  pendingProposalAt: string | null
  // taskRejectionReason/taskCancelReason/taskReviewedAt them (2026-10-13, yeu cau nguoi dung) -
  // doc lai Task.rejectionReason/cancelReason/reviewedAt (cung du lieu voi TaskResponse ben
  // Poster), dung cho the "Ung tuyen da dong" cua Tasker khi viec bi Admin tu choi/Poster huy.
  // taskReviewedAt la moc thoi gian Admin xu ly hau kiem gan nhat - CHI dung lam moc "luc Admin
  // tu choi" khi taskStatus=REJECTED, vi don ung tuyen khong tu doi status/respondedAt luc nay.
  taskRejectionReason: string | null
  taskCancelReason: string | null
  taskReviewedAt: string | null
  // distanceKm them (2026-10-15, yeu cau nguoi dung) - khoang cach haversine giua toa do ho so
  // Tasker va taskLat/taskLng (xem Javadoc MyApplicationResponse.java ben BE). Null neu Tasker
  // chua khai bao toa do trong ho so - an han muc khoang cach o ApplicationRow trong truong hop
  // nay thay vi hien gia tri sai/placeholder.
  distanceKm: number | null
  // bookingCompletedAt them (module Khieu nai) - cung nguon du lieu voi
  // TaskApplicationResponse.bookingCompletedAt ben phia Poster, dung cho the "DA GIAI NGAN"
  // o KhieuNaiDetailPage.tsx.
  bookingCompletedAt: string | null
  // paymentMethod them (module Khieu nai) - cung nguon du lieu voi
  // TaskApplicationResponse.paymentMethod ben phia Poster, null khi hasBooking=false.
  paymentMethod: PaymentMethod | null
  // Them 2026-11-09 (rework "lam lai, khong hoan tien") - cung nguon du lieu voi
  // TaskApplicationResponse ben phia Poster (xem Javadoc do).
  reworkDueAt: string | null
  reworkSubmittedAt: string | null
  reworkReviewDueAt: string | null
  reworkCount: number
  // pendingRescheduleProposedTime them (2026-10-27, yeu cau nguoi dung) - gio lam viec moi do POSTER
  // de xuat va Tasker chua tra loi; null neu khong co (hoac de xuat do chinh Tasker tao). Xem Javadoc
  // MyApplicationResponse.java ben BE.
  pendingRescheduleProposedTime: string | null
  // Ngay tien that (2026-10-28, khoi Thong ke o Tong quan): luc tam giu / luc giai ngan, null khi chua co booking / chua giai ngan - khop web/BE.
  escrowHeldAt: string | null
  escrowReleasedAt: string | null
  // Ly do don dang TIME_CHANGED_NEEDS_RECONFIRM (2026-11-06, gop xac nhan gio va gia thanh 1 nut "Van nhan viec"):
  // timeChangePending = Poster da doi gio ma chua xac nhan; priceRejectionPending = Poster da tu choi de xuat gia
  // ma chua co gia moi duoc dong y / chua xac nhan. previousScheduledAt/timeChangedAt chi co gia tri khi timeChangePending.
  timeChangePending: boolean
  priceRejectionPending: boolean
  // Viec gap (2026-11-15, V115) - xem TaskResponse.urgent; de the viec cua Tasker hien nhan "Việc cần gấp".
  taskUrgent: boolean
  // cancellationReason them (V152, 2026-12-17) - cung nguon du lieu voi
  // TaskApplicationResponse.cancellationReason ben phia Poster, chi khac null khi bookingStatus =
  // 'CANCELLED'. Dung de Tasker biet booking bi huy vi ly do gi (vd TASKER_NO_SHOW/
  // TASKER_CANCELLED_MID_JOB la do chinh Tasker, ghi nhan vi pham).
  cancellationReason: CancellationReason | null
}

/** Feed cong viec dang mo cho Tasker duyet - chi role TASKER goi duoc. */
export function browseOpenTasks(params: { categoryId?: string; keyword?: string } = {}) {
  const search = new URLSearchParams()
  if (params.categoryId) search.set('categoryId', params.categoryId)
  if (params.keyword) search.set('keyword', params.keyword)
  const qs = search.toString()
  return apiFetch<TaskFeedItemResponse[]>(`/tasks${qs ? `?${qs}` : ''}`)
}

/** Chi tiet 1 cong viec dang mo - dung khi Tasker vao thang URL /tim-viec/:id. */
export function getFeedTask(taskId: string) {
  return apiFetch<TaskFeedItemResponse>(`/tasks/${taskId}/browse`)
}

/**
 * 1 viec Tasker da duoc chon (da thanh toan, chua xong) co gio hen trung voi viec dang xem - khop
 * ScheduleConflictResponse o BE. "Trung" = gio hen cach nhau it hon tham so he thong
 * booking_conflict_window_minutes (FE khong biet con so nay, chi nhan ket qua da loc).
 */
export interface ScheduleConflict {
  taskId: string
  taskTitle: string
  scheduledAt: string
}

/** Cac viec Tasker da nhan trung gio voi viec nay - rong = khong trung. Chi tham khao, khong chan ung tuyen. */
export function getScheduleConflicts(taskId: string) {
  return apiFetch<ScheduleConflict[]>(`/tasks/${taskId}/schedule-conflicts`)
}

/** Tasker gui don ung tuyen 1 cong viec. */
export function applyToTask(taskId: string, payload: ApplyToTaskPayload) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/applications`, { method: 'POST', body: payload })
}

/** Tasker bam "Nhan tin hoi them" - tao don INQUIRING + mo kenh chat ngay (UC16 muc 2). */
export function createInquiry(taskId: string, message: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/applications/inquire`, {
    method: 'POST',
    body: { message },
  })
}

/** Tasker rut mot don dang PENDING hoac INQUIRING cua chinh minh. */
export function withdrawApplication(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/applications/${applicationId}/withdraw`, {
    method: 'POST',
  })
}

/** Tasker bam "Van nhan viec" sau khi Poster doi "Thoi gian mong muon" (UC07 Tier 3) - don dang TIME_CHANGED_NEEDS_RECONFIRM tro ve PENDING. */
export function reconfirmApplication(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/applications/${applicationId}/reconfirm`, {
    method: 'POST',
  })
}

/** Tasker bam "Ung tuyen" tu the "Dang hoi them" - chuyen thang 1 don dang INQUIRING thanh PENDING. */
export function applyFromInquiry(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/applications/${applicationId}/apply-from-inquiry`, {
    method: 'POST',
  })
}

/** Toan bo don ung tuyen (moi trang thai) cua chinh Tasker dang dang nhap - dung cho man "Viec da nhan". */
export function getMyApplications() {
  return apiFetch<MyApplicationResponse[]>('/tasks/applications/mine')
}

/** Poster xem danh sach ung vien cua 1 cong viec cua chinh minh. */
export function getTaskApplicants(taskId: string) {
  return apiFetch<TaskApplicationResponse[]>(`/tasks/${taskId}/applications`)
}

/**
 * Poster vua roi trang "Chi tiet cong viec" (2026-10-06, yeu cau nguoi dung) - doi moc da xem
 * danh sach ung vien sang bay gio, lam banner "moi"/"vua rut" het hien o lan xem tiep theo. Goi
 * fire-and-forget (bo qua loi) tu cleanup cua useEffect khi TaskDetailPage.tsx unmount - xem
 * Javadoc TaskApplicationService.markApplicantsViewed().
 */
export function markApplicantsViewed(taskId: string) {
  return apiFetch<void>(`/tasks/${taskId}/applications/mark-viewed`, { method: 'POST' })
}

/**
 * Poster vua mo trang "Chi tiet cong viec" nay (2026-10-10, yeu cau nguoi dung) - doi
 * posterHasViewed sang true vinh vien, lam dong thong bao "can xu ly" cua task nay tren the
 * "Viec cua toi" chuyen tu dam/co dau cham sang chu thuong o lan xem tiep theo. Goi
 * fire-and-forget (bo qua loi) ngay khi TaskDetailPage.tsx mo xong - xem Javadoc
 * TaskService.markTaskViewedByPoster() (BE).
 */
export function markTaskViewed(taskId: string) {
  return apiFetch<void>(`/tasks/${taskId}/mark-viewed`, { method: 'POST' })
}

/**
 * Kiem tra nhanh truoc khi mo dialog chon phuong thuc thanh toan (2026-11-08): resolve neu ung vien chon duoc, reject
 * ApiError 409 TASKER_SCHEDULE_CONFLICT (message san de toast) neu Tasker da nhan viec khac trung gio.
 */
export function checkCandidateSelectable(taskId: string, applicationId: string) {
  return apiFetch<null>(`/tasks/${taskId}/applications/${applicationId}/selectable`)
}

/**
 * Poster xac nhan mot ung vien (UC11 "Chon nguoi nay") kem phuong thuc thanh toan da chon -
 * tao booking-lite that (status CONFIRMED tu 2026-10-02, da giu tien that qua Payment - gia
 * lap, chua tich hop Sepay), cac ung vien con lai chuyen REJECTED_AUTO kem dong kenh chat.
 */
export function confirmApplication(taskId: string, applicationId: string, paymentMethod: PaymentMethod) {
  return apiFetch<ConfirmApplicationResponse>(`/tasks/${taskId}/applications/${applicationId}/confirm`, {
    method: 'POST',
    body: { paymentMethod },
  })
}

/**
 * Xin lai (hoac tao moi neu lan truoc PayOS loi) link thanh toan cho escrow dang PENDING cua
 * application nay (Checkpoint 10) - dung luc ThanhToanTamGiuPage.tsx tai lai trang, vi
 * checkoutUrl cua confirmApplication() chi tra duoc 1 lan luc vua confirm xong. Idempotent, goi
 * lai nhieu lan an toan.
 */
export function requestEscrowCheckoutLink(taskId: string, applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/${taskId}/applications/${applicationId}/escrow-checkout-link`, {
    method: 'POST',
  })
}

/**
 * Tra nguoc bookingId -> taskId/applicationId (Checkpoint 10) - dung boi PaymentReturnPage.tsx
 * (trang landing PayOS redirect ve sau thanh toan/huy, chi co bookingId trong query string).
 */
export interface BookingRedirect {
  taskId: string
  applicationId: string
}

export function resolveBookingRedirect(bookingId: string) {
  return apiFetch<BookingRedirect>(`/tasks/applications/by-booking/${bookingId}`)
}

/** Poster tu choi mot ung vien. */
export function rejectApplication(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/applications/${applicationId}/reject`, { method: 'POST' })
}

export interface InviteTaskerPayload {
  taskerId: string
  proposedPrice?: number
  message?: string
}

/**
 * Poster moi truc tiep mot Tasker nhan cong viec (UC09) - neu co proposedPrice, no duoc gui
 * vao kenh chat nhu 1 PRICE_PROPOSAL binh thuong ngay khi mo kenh, khong luu thang vao don.
 */
export function inviteTasker(taskId: string, payload: InviteTaskerPayload) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/invitations`, { method: 'POST', body: payload })
}

/** Tasker nhan mot loi moi truc tiep dang cho (INVITED) - chuyen PENDING. */
export function acceptInvite(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/invitations/${applicationId}/accept`, {
    method: 'POST',
  })
}

/** Tasker tu choi mot loi moi truc tiep dang cho (INVITED) - chan moi lai vinh vien cho cung task nay. */
export function declineInvite(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/invitations/${applicationId}/decline`, {
    method: 'POST',
  })
}

/**
 * Poster tu thu hoi mot loi moi Tasker chua phan hoi (INVITED -> INVITE_REVOKED, them
 * 2026-11-16) - dong luon kenh chat cua loi moi do. KHONG chan moi lai nguoi nay sau nay
 * (INVITE_REVOKED khong thuoc BLOCKING_APPLICATION_STATUSES ben BE).
 */
export function revokeInvite(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationResponse>(`/tasks/${taskId}/invitations/${applicationId}/revoke`, {
    method: 'POST',
  })
}

// Ma loi BE khi Poster moi mot nguoi dang co don/loi moi treo cho chinh task nay
// (ErrorCode.ALREADY_APPLIED) - SuggestedTaskersPanel.tsx bat rieng ma nay de giu nut o trang
// thai "Đã mời" thay vi tra ve "Mời" (bam lai chi nhan dung loi nay lan nua).
export const ALREADY_APPLIED_ERROR_CODE = 'TSK-409-ALREADY_APPLIED'

// Khop dung vn.taskconnect.task.api.ChangeType.
export type ChangeType = 'INITIAL_AGREEMENT' | 'SCOPE_CHANGE'

/** Khop dung TaskPriceHistoryEntryResponse.java - 1 dong lich su gia (chi ghi them), dung cho man "Lich su gia". */
export interface TaskPriceHistoryEntryResponse {
  id: string
  changeType: ChangeType
  amount: number
  note: string | null
  createdByAccountId: string
  createdByName: string | null
  createdAt: string
  acceptedByAccountId: string | null
  acceptedByName: string | null
  acceptedAt: string | null
  // Them 2026-09-21 - doc tu chat_messages.proposal_status (xem Javadoc BE) de phan biet dung
  // PROPOSED (con dang cho quyet dinh) voi REJECTED (da bi Tu choi hoac chinh nguoi de xuat Thu
  // hoi) thay vi chi suy tu acceptedAt == null nhu truoc (2 truong hop do trung nhau).
  status: ProposalStatus
}

/** Toan bo lich su gia cua 1 application - ca Poster va Tasker cua don do goi duoc. */
export function getPriceHistory(applicationId: string) {
  return apiFetch<TaskPriceHistoryEntryResponse[]>(`/tasks/applications/${applicationId}/price-history`)
}

// --- Chi phi phat sinh (quyet dinh nguoi dung 2026-10-02) - Tasker da ung tien mua vat tu/cong
// lam phat sinh, dang len lam bang chung minh bach de Poster tra lai sau khi hoan thanh. CHI
// dung duoc khi paymentMethod cua booking = FULL_ESCROW (xem Javadoc BE TaskExtraCostService).
// Day la co che RIENG voi "De xuat gia" (ChangeType/task_price_history) - khong lien quan gia
// chot, chi cong don them vao so tien Poster phai tra.

// Khop dung vn.taskconnect.task.api.ExtraCostBatchStatus.
// Them 'EXPIRED' 2026-10-14 - batch APPROVED ma phien "Nap" lien quan het han 15 phut chua thanh
// toan thi tu dong chuyen ve day (revert lazy, xem TaskExtraCostService.buildSummary() phia BE).
// Them 'CONFIRMED' 2026-10-31 (doi mo hinh "khoang gia + xac nhan gia thuc te", quyet dinh nguoi
// dung) - APPROVED gio la "da duyet khoang gia, chua tinh tien", chi CONFIRMED moi tinh vao tong.
export type ExtraCostBatchStatus = 'PENDING' | 'APPROVED' | 'CONFIRMED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED'

// Khop dung vn.taskconnect.task.api.ExtraCostWithdrawReason (them 2026-10-31) - bat buoc khi thu
// hoi 1 batch dang APPROVED (da duyet khoang gia), tuy chon khi con PENDING.
export type ExtraCostWithdrawReason = 'OUT_OF_STOCK' | 'WRONG_SPEC' | 'PRICE_MISMATCH' | 'OTHER'

export const EXTRA_COST_WITHDRAW_REASON_LABEL: Record<ExtraCostWithdrawReason, string> = {
  OUT_OF_STOCK: 'Hết hàng',
  WRONG_SPEC: 'Không đúng mẫu',
  PRICE_MISMATCH: 'Chênh giá',
  OTHER: 'Khác',
}

// Khop dung ExtraCostItemResponse.java - minAmount/maxAmount la khoang Tasker de xuat (bat buoc),
// actualAmount/receiptPhotoUrl chi co gia tri sau khi Tasker "Xac nhan gia thuc te" (batch CONFIRMED).
export interface ExtraCostItem {
  id: string
  name: string
  minAmount: number
  maxAmount: number
  actualAmount: number | null
  photoUrl: string | null
  receiptPhotoUrl: string | null
}

// Khop dung ExtraCostBatchResponse.java. totalAmount chi co gia tri (khac null) khi status =
// CONFIRMED - truoc do dung totalMinAmount/totalMaxAmount de hien khoang. confirmDeadlineAt la
// han 6h de Tasker xac nhan gia sau khi Poster duyet khoang gia (null ngoai trang thai APPROVED).
export interface ExtraCostBatch {
  id: string
  batchNo: number
  status: ExtraCostBatchStatus
  note: string | null
  items: ExtraCostItem[]
  totalAmount: number | null
  totalMinAmount: number
  totalMaxAmount: number
  submittedByAccountId: string
  submittedByName: string | null
  submittedAt: string
  reviewedByAccountId: string | null
  reviewedByName: string | null
  reviewedAt: string | null
  confirmDeadlineAt: string | null
  confirmedAt: string | null
  withdrawReasonCode: ExtraCostWithdrawReason | null
  withdrawReasonNote: string | null
}

/**
 * Toan bo buc tranh tien cua 1 application sau khi ASSIGNED - chi phi chot ban dau + cac batch
 * da CONFIRMED (tinh vao tong) + cac batch APPROVED dang cho Tasker mua & xac nhan gia (chua
 * tinh vao tong) + batch PENDING dang cho duyet khoang gia (neu co). Khop dung
 * ExtraCostMoneySummaryResponse.java.
 */
export interface ExtraCostMoneySummaryResponse {
  feeBaseAmount: number
  paymentMethod: PaymentMethod
  heldAmount: number
  confirmedBatches: ExtraCostBatch[]
  approvedBatches: ExtraCostBatch[]
  pendingBatch: ExtraCostBatch | null
  confirmedExtraTotal: number
  // = feeBaseAmount + tong cac batch da CONFIRMED - "Tong ban phai tra".
  requiredTotal: number
  // Phan con thieu so voi heldAmount hien tai (0 neu da du hoac thua) - dung hien "Can nap them" + nut "Nap".
  deltaNeeded: number
  // Them 2026-10-14 (Checkpoint 10) - link PayOS that cua phien "Nap" chi phi phat sinh dang
  // PENDING gan nhat, null neu khong co phien nao dang cho (da PAID het hoac chua tung "Nap").
  // Truoc day FE hoan toan bo qua field nay (xem ghi chu trong ThanhToanTamGiuPage.tsx).
  checkoutUrl: string | null
  // Han chot phien topup PENDING gan nhat (bao cao nguoi dung - dem nguoc 15p khong hien o man
  // "Nap them") - null cung dieu kien voi checkoutUrl.
  checkoutExpiresAt: string | null
}

/** Tong hop tien cua 1 application - ca Poster va Tasker cua don do goi duoc. */
export function getExtraCostSummary(applicationId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(`/tasks/applications/${applicationId}/extra-costs/summary`)
}

/**
 * 1 dong trong so thu nhap Tasker (Checkpoint 11) - khop EarningLedgerEntryResponse.java. Ghep
 * san ten viec/taskId tu phia backend (Task module, qua BookingFacade.findById()) vao dung
 * WithdrawRequestSummary cua Payment - FE khong phai tu ghep 2 API rieng nua. taskId/taskTitle
 * co the null neu khong suy ra duoc booking/task lien quan (hiem, xem Javadoc backend).
 */
export interface EarningLedgerEntry {
  id: string
  bookingId: string | null
  taskId: string | null
  taskTitle: string | null
  bankAccountId: string | null
  amount: number
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
  failureReason: string | null
  retryCount: number
  nextRetryAt: string | null
  createdAt: string
  completedAt: string | null
}

/** So thu nhap day du (kem ten viec) cua chinh Tasker dang goi - GET /tasks/applications/my-earnings. */
export function getMyEarnings() {
  return apiFetch<EarningLedgerEntry[]>('/tasks/applications/my-earnings')
}

// minAmount/maxAmount dung don vi dong (VND) khop dung ExtraCostItemInput.java - khac voi input
// "nghin dong" tren UI, quy doi o ExtraCostDialog.tsx truoc khi goi submitExtraCostBatch.
export interface ExtraCostItemInput {
  name: string
  minAmount: number
  maxAmount: number
  photoUrl?: string
}

/** Tasker dang 1 batch chi phi phat sinh moi (co the gom nhieu khoan), moi khoan la 1 khoang gia. */
export function submitExtraCostBatch(applicationId: string, note: string | undefined, items: ExtraCostItemInput[]) {
  return apiFetch<ExtraCostMoneySummaryResponse>(`/tasks/applications/${applicationId}/extra-costs`, {
    method: 'POST',
    body: { note, items },
  })
}

// Khop dung ConfirmExtraCostPriceRequest.java - Tasker xac nhan gia thuc te cho tung khoan cua 1
// batch dang APPROVED, bat buoc anh hoa don (receiptPhotoUrl) va gia phai nam trong [min, max].
export interface ConfirmExtraCostItemPrice {
  itemId: string
  actualAmount: number
  receiptPhotoUrl: string
}

/** Tasker xac nhan gia thuc te + hoa don cho batch da duoc duyet khoang gia - chuyen batch sang CONFIRMED. */
export function confirmExtraCostPrice(applicationId: string, batchId: string, items: ConfirmExtraCostItemPrice[]) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/confirm-price`,
    { method: 'POST', body: { items } },
  )
}

// Khop dung WithdrawExtraCostBatchRequest.java - reasonCode bat buoc khi batch dang APPROVED
// (tuy chon khi con PENDING), reasonNote bat buoc rieng khi reasonCode = 'OTHER' (validate ca 2
// phia FE lan BE, xem TaskExtraCostService.withdraw()).
export function withdrawExtraCostBatch(
  applicationId: string,
  batchId: string,
  reason?: { reasonCode: ExtraCostWithdrawReason; reasonNote?: string },
) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/withdraw`,
    { method: 'POST', body: reason },
  )
}

/** Poster dong y khoang gia mot batch chi phi phat sinh dang cho duyet - CHUA thanh toan ngay. */
export function approveExtraCostBatch(applicationId: string, batchId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/approve`,
    { method: 'POST' },
  )
}

/** Poster tu choi mot batch chi phi phat sinh dang cho duyet. */
export function rejectExtraCostBatch(applicationId: string, batchId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/reject`,
    { method: 'POST' },
  )
}

/** Poster bam "Nap" - tao phien PayOS that cho du so phai tra sau khi cac batch da duyet tang len. */
export function topUpExtraCostEscrow(applicationId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(`/tasks/applications/${applicationId}/extra-costs/top-up`, {
    method: 'POST',
  })
}

// --- Phi nen tang luong "tra tien mat" (quyet dinh nguoi dung 2026-10-15) - booking
// FEE_ONLY_ESCROW tu day khong con giu gi qua PayOS luc Poster chon Tasker, toan bo la tien mat
// giua Poster/Tasker. Tasker chi no lai phi nen tang cho TaskConnect SAU KHI Poster "Xac nhan
// hoan tat" - khop dung PlatformFeeObligationSummary.java.

export type PlatformFeeObligationStatus = 'PENDING' | 'OVERDUE' | 'PAID'

export interface PlatformFeeObligationSummary {
  id: string
  bookingId: string
  amount: number
  status: PlatformFeeObligationStatus
  dueAt: string
  checkoutUrl: string | null
}

/** Tasker xem nghia vu nop phi nen tang cua booking nay - null neu booking la FULL_ESCROW hoac chua nghiem thu xong. */
export function getPlatformFeeObligation(applicationId: string) {
  return apiFetch<PlatformFeeObligationSummary | null>(`/tasks/applications/${applicationId}/booking/platform-fee`)
}

// Trang thai thanh toan THAT (2026-11-10, bao cao nguoi dung) - khop BookingPayoutStatusResponse.java.
// Dung de PostAssignmentFlow.tsx tick RIENG buoc "Thanh toan" TRUOC buoc "Danh gia" (khong con gop
// chung 2 buoc nay vao cung 1 thoi diem nhu truoc - truoc day Booking chuyen COMPLETED la du de
// coi nhu "da thanh toan xong", trong khi payout cho Tasker/nop phi nen tang co the con dang xu ly
// bat dong bo qua PayOS).
export interface BookingPayoutStatusResponse {
  settled: boolean
  withdrawStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null
  feeObligationStatus: PlatformFeeObligationStatus | null
}

/** Trang thai thanh toan THAT cua booking nay - ca Poster lan Tasker deu goi duoc, dung de poll (5s) cho toi khi settled. */
export function getBookingPayoutStatus(applicationId: string) {
  return apiFetch<BookingPayoutStatusResponse>(`/tasks/applications/${applicationId}/booking/payout-status`)
}

/** Tasker bam "Thanh toan" cho nghia vu phi nen tang - xin checkoutUrl PayOS. */
export function requestPlatformFeeObligationCheckoutLink(applicationId: string) {
  return apiFetch<PlatformFeeObligationSummary | null>(
    `/tasks/applications/${applicationId}/booking/platform-fee/checkout-link`,
    { method: 'POST' },
  )
}

/** Mot nghia vu phi nen tang CHUA tra, kem ten viec - dung cho banner nhac no o TaskerOverview/TaskerJobsPage. */
export interface MyPlatformFeeObligation {
  bookingId: string
  taskId: string | null
  taskTitle: string | null
  amount: number
  status: PlatformFeeObligationStatus
  dueAt: string
}

/** Danh sach nghia vu phi nen tang CHUA tra cua chinh Tasker - rong neu khong con no gi. */
export function getMyPlatformFeeObligations() {
  return apiFetch<MyPlatformFeeObligation[]>('/tasks/applications/my-platform-fee-obligations')
}

export interface ExtraCostImageUploadUrlResponse {
  uploadUrl: string
  publicUrl: string
  expiresAt: string
}

/** Xin presigned PUT URL rieng tu de Tasker tu tai 1 anh minh chung chi phi phat sinh len S3. */
export function createExtraCostImageUploadUrl(applicationId: string, contentType: string) {
  return apiFetch<ExtraCostImageUploadUrlResponse>(`/tasks/applications/${applicationId}/extra-cost-images/upload-url`, {
    method: 'POST',
    body: { contentType },
  })
}

// --- Vong doi hoan tat Booking (quyet dinh nguoi dung 2026-10-05) - Tasker bao da xong, Poster
// xac nhan hoan tat. 2 buoc, KHONG co timeout tu dong (neu Poster khong phan hoi, booking treo o
// AWAITING_CONFIRMATION vo thoi han). Tu 2026-10-07, "Xac nhan hoan tat" CUNG giai ngan THAT
// ngay trong cung luoc goi (xem platformFee/taskerNetAmount tren BookingSummaryResponse) - chi
// danh gia hai chieu la VAN mo phong cuc bo trong PostAssignmentFlow.tsx - xem
// docs/PROGRESS-BOOKING-MODULE.md.

/** Khop dung BookingSummary.java. */
export interface BookingSummaryResponse {
  id: string
  applicationId: string
  taskId: string
  posterId: string
  taskerId: string
  feeBaseAmount: number
  paymentMethod: PaymentMethod
  status: BookingStatus
  scheduledAt: string | null
  // Chi khac null tren ket qua tra ve cua confirmApplicationCompletion() (giai ngan THAT vua
  // thanh cong ngay luc do, 2026-10-07) - cac ham khac luon tra null cho 2 truong nay.
  platformFee: number | null
  taskerNetAmount: number | null
  // Them 2026-10-14 (Checkpoint 10) - link PayOS cho escrow dang PENDING, chi khac null tren ket
  // qua cua requestEscrowCheckoutLink() ben duoi.
  checkoutUrl: string | null
  // Them 2026-11-09 (rework "lam lai, khong hoan tien") - xem Javadoc BookingSummary.java ben BE.
  reworkDueAt: string | null
  reworkSubmittedAt: string | null
  reworkReviewDueAt: string | null
  reworkCount: number
  // cancellationReason them (V152, 2026-12-17) - chi khac null khi status = 'CANCELLED', phan
  // biet 4 ly do huy. Xem CancellationReason.
  cancellationReason: CancellationReason | null
}

/** Tasker bam "Bat dau di chuyen" - Booking chuyen CONFIRMED -> MOVING. */
export function startBookingMoving(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/start-moving`, {
    method: 'POST',
  })
}

/** Tasker bam "Toi da den noi" - Booking chuyen MOVING -> ARRIVED. */
export function markBookingArrived(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/arrived`, {
    method: 'POST',
  })
}

/** Tasker bam "Bat dau lam" - Booking chuyen ARRIVED -> WORKING. */
export function startBookingWorking(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/start-working`, {
    method: 'POST',
  })
}

/**
 * Tasker gui vi tri hien tai - goi dinh ky tu luc MOVING (xem useGeolocationReporter.ts), dung
 * de Poster thay marker di chuyen live qua WebSocket (useBookingLocationSocket.ts).
 */
export function updateBookingTaskerLocation(applicationId: string, lat: number, lng: number) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/location`, {
    method: 'PATCH',
    body: { lat, lng },
  })
}

/** Tasker bam "Bao da xong" - Booking chuyen WORKING -> AWAITING_CONFIRMATION, cho Poster xac nhan. */
export function reportApplicationDone(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/report-done`, {
    method: 'POST',
  })
}

/**
 * Poster bam "Xac nhan hoan tat" - Booking chuyen AWAITING_CONFIRMATION -> COMPLETED, dong thoi
 * Task chuyen COMPLETED va giai ngan THAT cho Tasker (xem platformFee/taskerNetAmount tren
 * response, 2026-10-07).
 */
export function confirmApplicationCompletion(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/confirm-complete`, {
    method: 'POST',
  })
}

/**
 * Poster huy 1 lich hen dang CONFIRMED truoc gio hen (tinh nang 2026-11-11) - Booking VA Task
 * deu chuyen CANCELLED han (Task khong mo lai OPEN), hoan tien 100% neu la luong chuyen khoan (tu
 * dong o backend). BE tra 409 BOOKING_CANCELLATION_WINDOW_EXPIRED neu goi qua sat gio hen.
 */
export function cancelApplicationBooking(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/cancel`, {
    method: 'POST',
  })
}

/**
 * Poster huy 1 lich hen vi Tasker khong den dung gio hen (V152, 2026-12-17) - chi goi duoc sau
 * scheduledAt khi Tasker CHUA bam "Toi da den noi" (travelStatus con CONFIRMED). Booking va Task
 * chuyen CANCELLED, Tasker bi ghi nhan vi pham (UserFacade.recordViolation()), hoan tien 100% neu
 * la luong chuyen khoan. BE tra 409 BOOKING_NOT_YET_DUE_FOR_NO_SHOW neu goi qua som,
 * BOOKING_NOT_IN_NO_SHOW_STAGE neu Tasker da bam "Toi da den noi".
 */
export function cancelBookingForNoShow(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/cancel-no-show`, {
    method: 'POST',
  })
}

/**
 * Tasker tu huy giua chung khi dang MOVING/ARRIVED/WORKING (V152, 2026-12-17) - Booking va Task
 * chuyen CANCELLED, chinh Tasker bi ghi nhan vi pham (UserFacade.recordViolation()). BE tra 409
 * neu booking khong con o 1 trong 3 trang thai nay (vd da bao "Bao da xong").
 */
export function cancelBookingMidJob(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/cancel-mid-job`, {
    method: 'POST',
  })
}

// --- Rework "lam lai, khong hoan tien" (2026-11-09) - booking quay lai IN_REWORK sau khi 2 ben
// Dong y de xuat REDO_NO_REFUND hoac Admin ra verdict REQUIRE_REDO (xem ComplaintFacade). Cac ham
// nay goi cung controller booking/... nhu cac buoc vong doi khac, khong phai endpoint rieng theo
// bookingId nhu tai lieu thiet ke de xuat.

/** Tasker nop ket qua lam lai - Booking giu nguyen IN_REWORK, danh dau da nop + han nghiem thu 48h. */
export function submitRework(
  applicationId: string,
  checkedItems: string[],
  note?: string,
  attachmentFileUrls?: string[],
) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/rework/submit`, {
    method: 'POST',
    body: { checkedItems, note, attachmentFileUrls },
  })
}

/** Poster bam "Xac nhan dat yeu cau" - Booking chuyen IN_REWORK -> COMPLETED (khong doi completedAt). */
export function confirmRework(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/rework/confirm`, {
    method: 'POST',
  })
}

/** Poster bam "Chua dat, yeu cau hoan tien" - mo lai complaint sang ARBITRATION vong 2. */
export function rejectRework(applicationId: string, reason: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/rework/reject`, {
    method: 'POST',
    body: { reason },
  })
}

/** Khop ApplicationActivityStatsResponse.java - chi so ung tuyen cho man "Hieu qua ho so" (Tasker: ty le nhan viec; Poster: ung tuyen/viec). */
export interface ApplicationActivityStats {
  taskerDecidedCount: number
  taskerAcceptedCount: number
  taskerSuccessRatePercent: number | null
  posterPublishedTaskCount: number
  posterApplicationCount: number
  posterAvgApplicationsPerTask: number | null
}

/** GET /tasks/applications/my-activity-stats - chi so ung tuyen cua chinh minh o ca hai vai. */
export function getMyActivityStats() {
  return apiFetch<ApplicationActivityStats>('/tasks/applications/my-activity-stats')
}

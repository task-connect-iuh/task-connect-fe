import { apiFetch } from './client.ts'

// Khop dung vn.taskconnect.payment.api.{BankAccountStatus,WithdrawRequestStatus}.

export type BankAccountStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED'

export type WithdrawRequestStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

/** Khop vn.taskconnect.payment.api.dto.WalletSummary - vi Tasker (tien da giai ngan, chua chuyen het). */
export interface WalletSummary {
  accountId: string
  balance: number
}

/**
 * Tong hop tam giu/giai ngan/vi cho trang Overview (yeu cau nguoi dung 2026-10-20) - khop vn.taskconnect.payment.api.dto.OverviewSummary.
 * Dung chung cho ca Poster va Tasker - vai tro nao thi chi lay truong lien quan.
 */
export interface OverviewSummary {
  /** Tong held_amount dang giu (HELD) cua tat ca booking accountId nay la POSTER - dung cho the "Tien dang tam giu" cua Poster. */
  heldAsPoster: number
  /** Tong held_amount da giai ngan (RELEASED) cua tat ca booking accountId nay la POSTER - dung cho the "Da giai ngan" cua Poster. */
  releasedAsPoster: number
  /** Tong held_amount dang giu (HELD) cua tat ca booking accountId nay la TASKER - dung cho the "Dang tam giu cho ban" cua Tasker. */
  heldAsTasker: number
  /**
   * Tong tien da duoc chi tra thanh cong (COMPLETED) cho tasker nay - dung cho the "Tong thu
   * nhap" cua Tasker. Tinh tu payment_withdraw_requests.amount voi status = COMPLETED (tien
   * da duoc chuyen ve ngan hang that su, khong con trong vi).
   */
  completedPayouts: number
}

/** Khop vn.taskconnect.payment.api.dto.WalletTransactionSummary. */
export interface WalletTransactionSummary {
  id: string
  type: string
  amount: number
  note: string | null
  createdAt: string
}

/** Khop vn.taskconnect.payment.api.dto.BankAccountSummary - maskedAccountNumber da che, vd "******1234". */
export interface BankAccountSummary {
  id: string
  bankBin: string
  maskedAccountNumber: string
  accountHolderName: string
  status: BankAccountStatus
  createdAt: string
}

/**
 * Khop vn.taskconnect.payment.api.dto.WithdrawRequestSummary - 1 dong trong "so thu nhap" Tasker.
 * bookingId/bankAccountId them Checkpoint 10 (dung de FE ghep ten viec/tai khoan, PaymentFacade
 * khong tu ghep vi khong duoc goi nguoc len Booking/Task - xem Javadoc DTO phia backend).
 */
export interface WithdrawRequestSummary {
  id: string
  bookingId: string | null
  bankAccountId: string | null
  amount: number
  status: WithdrawRequestStatus
  failureReason: string | null
  retryCount: number
  nextRetryAt: string | null
  createdAt: string
  completedAt: string | null
}

/** So du vi hien tai cua chinh Tasker dang goi - GET /payment/wallet. */
export function getWallet() {
  return apiFetch<WalletSummary>('/payment/wallet')
}

/**
 * Tong hop tam giu/giai ngan/vi cho trang Overview (yeu cau nguoi dung 2026-10-20) - GET /payment/overview.
 * Dung chung cho ca Poster va Tasker - vai tro nao thi chi lay truong lien quan.
 */
export function getOverviewSummary() {
  return apiFetch<OverviewSummary>('/payment/overview')
}

/** Lich su giao dich vi, moi nhat truoc - GET /payment/wallet/transactions. */
export function getWalletTransactions() {
  return apiFetch<WalletTransactionSummary[]>('/payment/wallet/transactions')
}

/** Danh sach yeu cau chi tra (= "so thu nhap"), moi nhat truoc - GET /payment/withdrawals. */
export function getWithdrawals() {
  return apiFetch<WithdrawRequestSummary[]>('/payment/withdrawals')
}

/**
 * Kich hoat lai DUNG 1 yeu cau chi tra da FAILED han (het 6 lan retry tu dong) - khong duoc
 * chon lai so tien/tai khoan, xem Javadoc PaymentFacade.retryFailedPayout() phia backend.
 */
export function retryWithdrawal(withdrawRequestId: string) {
  return apiFetch<WithdrawRequestSummary>(`/payment/withdrawals/${withdrawRequestId}/retry`, { method: 'POST' })
}

/** Danh sach tai khoan ngan hang da lien ket cua chinh Tasker, moi nhat truoc. */
export function getBankAccounts() {
  return apiFetch<BankAccountSummary[]>('/payment/bank-accounts')
}

/**
 * Lien ket 1 tai khoan ngan hang moi - accountHolderName phai khop ten da KYC VERIFIED (backend
 * tu chuan hoa dau/hoa thuong roi so sanh), nem PAY-400-BANK_ACCOUNT_NAME_MISMATCH neu sai,
 * PAY-409-BANK_ACCOUNT_ALREADY_LINKED neu trung, PAY-409-KYC_NOT_VERIFIED neu chua KYC.
 */
export function linkBankAccount(bankBin: string, bankAccountNumber: string, accountHolderName: string) {
  return apiFetch<BankAccountSummary>('/payment/bank-accounts', {
    method: 'POST',
    body: { bankBin, bankAccountNumber, accountHolderName },
  })
}

/**
 * Lien ket tai khoan ngan hang nhan hoan tien cho Poster (module Complaint) - CHI so ten
 * khop ho so (UserFacade.findProfile().fullName()), KHONG yeu cau KYC day du nhu Tasker,
 * xem Javadoc PaymentFacade.linkBankAccountForRefund() phia backend. Dung route rieng
 * "/bank-accounts/refund" (khac Tasker) - them 2026-11-01 cung luc voi man "Gui khieu nai".
 */
export function linkBankAccountForRefund(bankBin: string, bankAccountNumber: string, accountHolderName: string) {
  return apiFetch<BankAccountSummary>('/payment/bank-accounts/refund', {
    method: 'POST',
    body: { bankBin, bankAccountNumber, accountHolderName },
  })
}

/** Danh sach tai khoan ngan hang da lien ket cua chinh Poster dang goi (nhan hoan tien khieu nai). */
export function getBankAccountsForRefund() {
  return apiFetch<BankAccountSummary[]>('/payment/bank-accounts/refund')
}

/**
 * Danh sach ngan hang hay dung de lien ket rut tien - PayOS khong co endpoint tra danh sach
 * ngan hang kem BIN (da kiem tra docs/api cua PayOS), nen tam liet ke thu cong cac ngan hang
 * TMCP lon nhat VN. Mo rong danh sach nay khi can them ngan hang khac - khong anh huong backend
 * (bankBin la chuoi tu do, khong validate theo whitelist).
 */
export const COMMON_BANKS: Array<{ bin: string; name: string }> = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970423', name: 'TPBank' },
]

export function bankNameByBin(bin: string): string {
  return COMMON_BANKS.find((b) => b.bin === bin)?.name ?? bin
}

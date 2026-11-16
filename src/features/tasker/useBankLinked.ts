import { useEffect, useState } from 'react'
import { getBankAccounts } from '../../api/payment.ts'

/**
 * Tasker da co tai khoan ngan hang VERIFIED chua - BE chan Gui ung tuyen, Ung tuyen tu don hoi them va Nhan
 * loi moi khi chua co (TaskApplicationService.apply/applyFromInquiry, TaskerInviteService.accept), nen FE bao
 * truoc de khoa nut thay vi cho loi sau khi bam. bankMissing chi true khi BIET CHAC la chua co: dang tai hoac
 * loi mang thi false (khong chan, BE van la noi thuc thi that).
 */
export function useBankLinked(): { bankMissing: boolean } {
  const [verified, setVerified] = useState<boolean | null>(null)

  useEffect(() => {
    getBankAccounts()
      .then((accounts) => setVerified(accounts.some((a) => a.status === 'VERIFIED')))
      .catch(() => setVerified(null))
  }, [])

  return { bankMissing: verified === false }
}

/** Tooltip chung cho nut bi khoa vi chua lien ket ngan hang. */
export const BANK_MISSING_HINT = 'Cần liên kết tài khoản ngân hàng ở mục Thu nhập trước khi ứng tuyển hoặc nhận lời mời'

import type { TaskApplicationStatus } from '../../api/tasks.ts'

/**
 * Trang thai nut "Mời" cua 1 the goi y Tasker. 'invited' = da co loi moi cua chinh Poster dang
 * treo (status INVITED); 'applied' = nguoi nay da la ung vien cua viec nay theo duong khac (tu
 * ung tuyen, dang hoi them, hoac da tung tu choi/bi tu choi) nen backend chan moi them - 2
 * truong hop deu khoa nut nhung noi dung khac nhau, de Poster khong tuong minh da moi mot nguoi
 * thuc ra tu ung tuyen. Tach ra file rieng vi dung chung o ca SuggestedTaskersPanel.tsx va
 * SuggestedTaskerDetailDialog.tsx (panel da import dialog nen khong de o panel duoc).
 */
export type InviteState = 'idle' | 'inviting' | 'invited' | 'applied'

// Cac trang thai don khien backend chan tao loi moi moi cho cung cap task+tasker - KHOP dung
// BLOCKING_APPLICATION_STATUSES cua TaskApplicationService.java (tru INVITED da xet rieng thanh
// 'invited'). Luu y INVITE_REVOKED/INVITE_EXPIRED/WITHDRAWN/REJECTED_AUTO KHONG co trong danh
// sach nay: moi lai duoc, nen nut phai mo lai cho nhung nguoi do.
export const BLOCKED_FOR_NEW_INVITE_STATUSES: TaskApplicationStatus[] = [
  'PENDING', 'INQUIRING', 'DECLINED', 'REJECTED', 'TIME_CHANGED_NEEDS_RECONFIRM',
]

/**
 * Nhan nut "Mời" theo trang thai - dung chung cho ca 3 noi hien nut (the featured, the gon,
 * modal chi tiet). full=true cho nut rong o the featured/modal ("Mời làm việc này"), false cho
 * nut hep o the gon ("Mời").
 */
export function inviteButtonLabel(state: InviteState, full: boolean) {
  if (state === 'invited') return 'Đã mời'
  if (state === 'applied') return 'Đã là ứng viên'
  if (state === 'inviting') return 'Đang gửi…'
  return full ? 'Mời làm việc này' : 'Mời'
}

/** Icon nut "Mời" theo trang thai - check khi da khoa (da moi/da la ung vien), send khi con moi duoc. */
export function inviteButtonIcon(state: InviteState) {
  return state === 'invited' || state === 'applied' ? 'check' : 'send'
}

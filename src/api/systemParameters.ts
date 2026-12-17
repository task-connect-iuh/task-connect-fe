import { apiFetch } from './client.ts'

// Khop dung vn.taskconnect.admin.dto.response.SystemParametersResponse - nguong nghiep vu doc
// dong tu backend (khong hardcode o FE, dung tinh than voi rule "khong hardcode trong Java" cua
// 02-source-of-truth.md), dung de validate phia client truoc khi upload dinh kem chat (them
// 2026-09-26) va cac widget xem truoc khac.
export interface SystemParametersResponse {
  platformFeeRate: number
  maxConcurrentInvitesPerTask: number
  inviteExpiryHours: number
  chatMessageRecallWindowMinutes: number
  chatMaxPinnedMessagesPerChannel: number
  chatImageMaxCountPerMessage: number
  chatImageMaxSizeMb: number
  chatVideoMaxCountPerMessage: number
  chatVideoMaxSizeMb: number
  chatVideoMaxDurationSeconds: number
  chatFileMaxCountPerMessage: number
  chatFileMaxSizeMb: number
  chatVoiceMaxDurationSeconds: number
  chatVoiceMaxSizeMb: number
  // Them 2026-10-14 (Checkpoint 10) - han thanh toan escrow tinh bang phut (V70, mac dinh 15),
  // dung de ThanhToanTamGiuPage.tsx hien dem nguoc, khong hardcode.
  escrowPaymentTimeoutMinutes: number
  // Them 2026-11-05 (V104, mac dinh 180) - 2 viec cua cung Tasker co gio hen cach nhau it hon so phut nay
  // la trung gio; dung cho banner "Hai viec da nhan sat gio nhau" o TaskerJobsPage.tsx.
  bookingConflictWindowMinutes: number
  // Them 2026-11-13 (V114) - gio hen viec OPEN phai cach hien tai it nhat so phut nay (mac dinh 180) khi dang/sua
  // gio/chon Tasker; va so gio an han (mac dinh 24) truoc khi viec co ung vien qua gio hen tu het han.
  taskMinLeadMinutes: number
  taskExpiryGraceHours: number
  // Them 2026-11-15 (V115) - so gio toi da tu luc dang den gio hen de viec duoc coi la viec gap (mac dinh 6); viec hen
  // trong cung ngay Viet Nam cung la gap. Dung de bao truoc "viec nay se duoc gan nhan Viec gap" luc Poster chon gio.
  taskUrgentWindowHours: number
  // Them 2026-11-16 (V117) - so phut truoc gio hen ma de xuat doi gio tu het han va khong tao/dong y duoc nua (mac dinh 60);
  // dung de vo hieu hoa nut "Doi gio" sau moc nay.
  rescheduleProposalExpiryLeadMinutes: number
  // Them 2026-11-16 (V119) - Tasker chi bam duoc "Bat dau di chuyen" khi con toi da so phut nay toi gio hen (mac dinh 180).
  bookingStartMovingLeadMinutes: number
  // Them 2026-12-17 (V152) - Tasker con CONFIRMED qua gio hen bao nhieu phut (mac dinh 30) thi bi canh bao
  // (BOOKING_NO_SHOW_WARNING), va qua gio hen bao nhieu gio (mac dinh 2) thi Poster huy duoc vi khong den.
  bookingNoShowWarningMinutes: number
  bookingNoShowCancelHours: number
}

/** Doc cac nguong van hanh cong khai (moi tai khoan da dang nhap goi duoc) - GET /api/v1/system-parameters. */
export function getSystemParameters() {
  return apiFetch<SystemParametersResponse>('/system-parameters')
}

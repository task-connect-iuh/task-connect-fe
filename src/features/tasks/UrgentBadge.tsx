import { Badge } from '@ds/components/core/Badge'

/**
 * Nhan "Viec can gap" (2026-11-15, V115) - mau vang theo yeu cau nguoi dung: dung tong "warning" co san cua design system
 * (--warning, ho amber), KHONG dung tong "money" (--money danh rieng cho tien). Van chi la nhan trung tinh, KHONG dem
 * nguoc. Dung chung cho the viec cua Poster, feed va the viec cua Tasker.
 */
export function UrgentBadge() {
  return <Badge tone="warning" icon="zap">Việc cần gấp</Badge>
}

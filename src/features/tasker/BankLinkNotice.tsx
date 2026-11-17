import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Button } from '@ds/components/core/Button'

/**
 * Khung canh bao "chua lien ket tai khoan ngan hang" dung chung cho cac cho Tasker sap ung tuyen/nhan loi moi
 * (chi tiet viec, danh sach Viec cua toi, hoi them) - kem nut dan toi trang Thu nhap de lien ket. Hoi them van
 * dung duoc, BE chi chan buoc ung tuyen/nhan loi moi.
 */
export function BankLinkNotice({ title = 'Cần liên kết tài khoản ngân hàng để ứng tuyển' }: { title?: string }) {
  const navigate = useNavigate()
  return (
    <Alert
      tone="warning"
      title={title}
      action={<Button size="sm" variant="secondary" icon="landmark" onClick={() => navigate('/thu-nhap')}>Liên kết ngay</Button>}
    >
      Tiền công sẽ tự chuyển về tài khoản này khi người đăng xác nhận hoàn tất. Bạn vẫn có thể nhắn hỏi thêm người đăng trước.
    </Alert>
  )
}

import { Button } from '@ds/components/core/Button'
import { startCall, useCallStore } from './callManager.ts'

interface CallButtonProps {
  /** Application cua booking dang thuc hien (null = chua co, nut bi vo hieu). */
  applicationId: string | null
  /** Ten nguoi se duoc goi (hien o giao dien cuoc goi). */
  peerName: string
  /** Nam trong cua so cho phep goi (khop BE ChatCallService.requireCallWindowOpen) - false thi vo hieu hoa. */
  enabled: boolean
  /** Kich thuoc nut - "sm" cho hang nut o the danh sach viec. */
  size?: 'sm' | 'md'
  /** Nhan nut, mac dinh "Goi {peerName}". */
  label?: string
}

/**
 * Nut "Goi" cuoc goi thoai trong app (2026-11-16): bam la xin micro roi do chuong ben kia. Vo hieu khi ngoai cua so cho
 * phep goi hoac dang co cuoc goi khac; BE van la noi quyet dinh cuoi (CHT-409-CALL_NOT_ALLOWED).
 */
export function CallButton({ applicationId, peerName, enabled, size = 'md', label }: CallButtonProps) {
  const phase = useCallStore((state) => state.phase)
  return (
    <Button
      variant="secondary" size={size} icon="phone" disabled={!applicationId || !enabled || phase !== 'idle'}
      onClick={() => { if (applicationId) void startCall(applicationId, peerName) }}
    >
      {label ?? `Gọi ${peerName}`}
    </Button>
  )
}

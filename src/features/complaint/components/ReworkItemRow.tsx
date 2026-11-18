import type { ReactNode } from 'react'
import { Badge } from '@ds/components/core/Badge'
import { Checkbox } from '@ds/components/forms/Checkbox'
import { IconButton } from '@ds/components/core/IconButton'
import type { BadgeProps } from '@ds/components/core/Badge'

interface ReworkItemRowProps {
  index: number
  label: string
  /** Khi co, hien Checkbox thay vi so thu tu tinh (dung cho man "Nop ket qua lam lai" cua Tasker). */
  checked?: boolean
  onToggle?: () => void
  /** Badge trang thai ben phai, vd "Chua nop"/"Da nop" - khong co du lieu tung hang muc nen dung chung 1 trang thai cho ca danh sach. */
  statusLabel?: string
  statusTone?: BadgeProps['tone']
  /** Nut xoa (man de xuat lam lai cua Poster, truoc khi gui). */
  onRemove?: () => void
  disabled?: boolean
  /** Them 2026-11-10 (phan hoi nguoi dung) - khu upload anh rieng cho hang muc nay (EvidenceUploader scoped theo item) thay vi 1 khu chung cho ca danh sach. */
  children?: ReactNode
}

/**
 * 1 dong "hang muc can lam lai" dang the noi bat (so thu tu trong vong tron + vien) - thay cho
 * kieu danh sach "+" phang truoc do (2026-11-10, phan hoi nguoi dung: "thiet ke lai cac dong do 1
 * do 2 do 3 ... nhin cho no noi bat hon"). Dung chung o: dialog de xuat lam lai, the dong y da dong,
 * the nop ket qua lam lai (Tasker), the nghiem thu ket qua lam lai (Poster).
 */
export function ReworkItemRow({ index, label, checked, onToggle, statusLabel, statusTone, onRemove, disabled, children }: ReworkItemRowProps) {
  const interactive = onToggle !== undefined
  return (
    <div
      className="flex flex-col"
      style={{
        border: `var(--bw-hair) solid var(--border-subtle)`,
        borderRadius: 'var(--r-md)',
        padding: 'var(--sp-3) var(--sp-4)',
        background: checked ? 'var(--brand-tint)' : 'var(--surface-card)',
        gap: 'var(--sp-3)',
      }}
    >
      <div className="flex items-center gap-3">
        {interactive ? (
          <Checkbox checked={!!checked} onChange={onToggle} disabled={disabled} />
        ) : (
          <span
            className="tc-num flex items-center justify-center"
            style={{
              width: 26,
              height: 26,
              flex: 'none',
              borderRadius: '50%',
              background: 'var(--brand-tint)',
              color: 'var(--brand-strong)',
              fontWeight: 'var(--fw-black)',
              fontSize: 'var(--fs-sm)',
            }}
          >
            {index + 1}
          </span>
        )}
        <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-heading)', lineHeight: 1.45 }}>
          {label}
        </span>
        {statusLabel && <Badge tone={statusTone ?? 'neutral'}>{statusLabel}</Badge>}
        {onRemove && (
          <IconButton icon="x" label="Xoá hạng mục" title="Xoá hạng mục" size="sm" variant="ghost" disabled={disabled} onClick={onRemove} />
        )}
      </div>
      {children}
    </div>
  )
}

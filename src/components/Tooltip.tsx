import type { ReactNode } from 'react'

interface TooltipProps {
  label: string
  /**
   * Canh le nhan so voi phan tu con. 'center' (mac dinh) can giua; 'end' can mep phai cua
   * nhan trung mep phai phan tu con - dung khi control nam sat canh phai cua mot khung co
   * overflow: hidden (vd header chat trong Card), neu can giua thi nhan bi cat mat.
   */
  align?: 'center' | 'end'
  children: ReactNode
}

/**
 * Nhan ten hien duoi phan tu con khi tro chuot vao hoac focus bang ban phim (khong chi
 * hover chuot, de khong bo sot nguoi dung dieu huong bang Tab). Dung cho icon-only control
 * (IconButton...) khong co chu hien san canh icon. Component dung chung, khong thuoc @ds -
 * DS chua co san Tooltip.
 */
export function Tooltip({ label, align = 'center', children }: TooltipProps) {
  return (
    <span className="relative inline-flex group">
      {children}
      <span
        className="pointer-events-none absolute opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 px-2 py-1"
        style={{
          top: '100%',
          left: align === 'end' ? 'auto' : '50%',
          right: align === 'end' ? 0 : 'auto',
          transform: align === 'end' ? 'none' : 'translateX(-50%)',
          marginTop: 'var(--sp-2)',
          borderRadius: 'var(--r-sm)',
          background: 'var(--teal-900)',
          color: 'var(--white)',
          fontSize: 'var(--fs-xs)',
          fontWeight: 'var(--fw-semibold)',
          whiteSpace: 'nowrap',
          transition: 'opacity var(--dur-fast) var(--ease)',
          zIndex: 20,
        }}
      >
        {label}
      </span>
    </span>
  )
}

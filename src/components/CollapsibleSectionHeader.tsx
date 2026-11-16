import { Icon } from '@ds/components/core/Icon'

interface CollapsibleSectionHeaderProps {
  title: string
  count: number
  subtitle?: string | null
  open: boolean
  onToggle: () => void
}

/**
 * Header bam duoc de dong/mo 1 khoi trong danh sach (vd "Ung vien"/"Dang hoi them" o
 * TaskDetailPage.tsx cua Poster, "Da ung tuyen"/"Dang hoi them" o tab "Dang ghep viec" cua
 * TaskerJobsPage.tsx). Chevron doi huong (xuong/phai) theo trang thai dong/mo, subtitle tuy
 * chon, an han khi null. Tach khoi TaskDetailPage.tsx 2026-11-04 de 2 vai tro dung chung.
 */
export function CollapsibleSectionHeader({ title, count, subtitle, open, onToggle }: CollapsibleSectionHeaderProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="tc-collapse-header flex items-center gap-2 flex-wrap"
      style={{
        width: '100%', textAlign: 'left', border: 'none', borderRadius: 'var(--r-md)',
        padding: 'var(--sp-2)', margin: 'calc(var(--sp-2) * -1) 0', cursor: 'pointer',
      }}
    >
      <Icon
        name="chevron-down"
        size={18}
        style={{
          transition: 'transform var(--dur-fast) var(--ease)',
          transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
          flexShrink: 0,
          color: 'var(--text-muted)',
        }}
      />
      <h2 style={{ fontSize: 'var(--fs-h3)', margin: 0 }}>{title} ({count})</h2>
      {subtitle && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{subtitle}</span>}
    </button>
  )
}

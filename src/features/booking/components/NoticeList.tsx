import type { ReactNode } from 'react'
import { Icon } from '@ds/components/core/Icon'

export interface NoticeRow {
  key: string
  icon: string
  text: ReactNode
}

/**
 * Khoi thong bao tren the viec (2026-11-07, yeu cau nguoi dung) - dung chung cho TaskerJobsPage.tsx
 * (ApplicationRow) va MyTasksPage.tsx (TaskRow cua Poster) de 2 vai tro giong het nhau. Moi
 * thong bao 1 hang rieng co icon rieng, ngan cach bang duong ke nhat, cung nam trong 1 khung nen
 * vang nhat - thay cho Alert cua DS (chi co 1 icon cho ca khoi nen nhieu thong bao khac loai bi
 * gop chung 1 icon, cau dai kho doc). Phan quan trong (gia, gio) nen in dam o noi goi.
 */
export function NoticeList({ rows }: { rows: NoticeRow[] }) {
  if (rows.length === 0) return null
  return (
    <div
      style={{
        display: 'flex', flexDirection: 'column', background: 'var(--warning-tint)',
        border: 'var(--bw-hair) solid var(--border-subtle)', borderRadius: 'var(--r-md)', overflow: 'hidden',
      }}
    >
      {rows.map((row, index) => (
        <div
          key={row.key}
          className="flex items-start gap-3"
          style={{
            padding: 'var(--sp-3) var(--sp-4)', fontSize: 'var(--fs-sm)', lineHeight: 1.5, color: 'var(--text-body)',
            borderTop: index > 0 ? 'var(--bw-hair) solid var(--border-subtle)' : undefined,
          }}
        >
          <Icon name={row.icon} size={18} style={{ color: 'var(--amber-700)', flexShrink: 0, marginTop: 2 }} />
          <div style={{ minWidth: 0 }}>{row.text}</div>
        </div>
      ))}
    </div>
  )
}

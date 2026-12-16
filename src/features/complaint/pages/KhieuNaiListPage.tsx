import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@ds/components/feedback/Alert'
import { Badge } from '@ds/components/core/Badge'
import { Card } from '@ds/components/core/Card'
import { EmptyState } from '@ds/components/feedback/EmptyState'
import { Icon } from '@ds/components/core/Icon'
import { Tabs } from '@ds/components/navigation/Tabs'
import { AppShell } from '../../../components/AppShell.tsx'
import { useAuthStore } from '../../../stores/useAuthStore.ts'
import { ApiError } from '../../../api/client.ts'
import { listComplaintsAsPoster, listComplaintsAsTasker } from '../../../api/complaint.ts'
import type { ComplaintSummary } from '../../../api/complaint.ts'
import { formatChatTime, formatVnd } from '../../../features/chat/chatFormat.ts'
import { COMPLAINT_REASON_LABEL, COMPLAINT_STATUS_LABEL, COMPLAINT_STATUS_TONE, isComplaintOpen } from '../../../features/complaint/complaintFormat.ts'

type ListTab = 'open' | 'closed'

/** Mot dong khieu nai trong danh sach - khong co tieu de task (ComplaintSummary khong mang
 * kem ten viec), dung reason + so tien de nguoi dung nhan ra dung khieu nai nao. */
function ComplaintRow({ complaint, onSelect }: { complaint: ComplaintSummary; onSelect: () => void }) {
  return (
    <Card interactive padding="var(--sp-4) var(--sp-5)" onClick={onSelect} style={{ cursor: 'pointer' }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-col gap-1" style={{ minWidth: 0 }}>
          <div className="flex items-center gap-2 flex-wrap">
            <strong style={{ fontSize: 'var(--fs-body)' }}>{COMPLAINT_REASON_LABEL[complaint.reason]}</strong>
            <Badge tone={COMPLAINT_STATUS_TONE[complaint.status]}>{COMPLAINT_STATUS_LABEL[complaint.status]}</Badge>
          </div>
          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 480 }}>
            {complaint.description}
          </p>
        </div>
        <div className="flex items-center gap-3" style={{ flexShrink: 0 }}>
          {complaint.requestedAmount != null && (
            <span className="tc-num" style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)' }}>{formatVnd(complaint.requestedAmount)}</span>
          )}
          <span className="tc-num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{formatChatTime(complaint.createdAt)}</span>
          <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
        </div>
      </div>
    </Card>
  )
}

/**
 * Man "Khiếu nại" (/khieu-nai, screen 06) - danh sach khieu nai cua chinh nguoi dung dang goi,
 * tab Dang mo (NEGOTIATING/ARBITRATION)/Da dong (AGREED/WITHDRAWN/RESOLVED/REJECTED), dung chung
 * cho ca Poster va Tasker (goi dung endpoint theo activeRole, cung pattern voi badge o AppShell.tsx).
 */
export function KhieuNaiListPage() {
  const navigate = useNavigate()
  const activeRole = useAuthStore((state) => state.activeRole)
  const [complaints, setComplaints] = useState<ComplaintSummary[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [tab, setTab] = useState<ListTab>('open')

  useEffect(() => {
    const load = activeRole === 'tasker' ? listComplaintsAsTasker : listComplaintsAsPoster
    load()
      // "?? []" - apiFetch() tra ve undefined khi BE phan hoi 204 (chua co khieu nai nao), khong
      // phai null; neu khong guard, "complaints == null" o duoi se dung mai o trang thai "dang tai" (2026-12-01).
      .then((list) => setComplaints(list ?? []))
      .catch((error) => setLoadError(error instanceof ApiError ? error.message : 'Không tải được danh sách khiếu nại.'))
  }, [activeRole])

  const openComplaints = useMemo(() => (complaints ?? []).filter((c) => isComplaintOpen(c.status)), [complaints])
  const closedComplaints = useMemo(() => (complaints ?? []).filter((c) => !isComplaintOpen(c.status)), [complaints])
  const shown = tab === 'open' ? openComplaints : closedComplaints

  return (
    <AppShell navValue="complaints" title="Khiếu nại">
      {loadError && <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert>}
      <div className="flex flex-col gap-4">
        <Tabs
          tabs={[
            { value: 'open', label: 'Đang mở', count: openComplaints.length },
            { value: 'closed', label: 'Đã đóng', count: closedComplaints.length },
          ]}
          value={tab}
          onChange={(value) => setTab(value as ListTab)}
        />
        {complaints == null && !loadError && (
          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Đang tải…</p>
        )}
        {complaints != null && shown.length === 0 && (
          <EmptyState
            icon="shield-check"
            title={tab === 'open' ? 'Không có khiếu nại nào đang mở' : 'Chưa có khiếu nại nào đã đóng'}
          />
        )}
        {shown.map((complaint) => (
          <ComplaintRow key={complaint.id} complaint={complaint} onSelect={() => navigate(`/khieu-nai/${complaint.id}`)} />
        ))}
      </div>
    </AppShell>
  )
}

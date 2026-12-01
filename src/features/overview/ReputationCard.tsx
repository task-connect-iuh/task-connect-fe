import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@ds/components/core/Button'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { DataRow } from '@ds/components/marketplace/DataRow'
import { TrustScore } from '@ds/components/marketplace/TrustScore'
import { getMyPerformance, getMyPosterPerformance, getMyReputation } from '../../api/reviews.ts'
import type { PosterPerformance, ReputationView, TaskerPerformance } from '../../api/reviews.ts'

const pct = (value: number | null) => (value != null ? `${value}%` : '—')

/**
 * The "Uy tin cua ban" o cot phai trang Tong quan (2026-12-01, yeu cau nguoi dung) - CUNG chi so voi the ho so cong khai
 * (PublicProfileView: "Hieu suat lam viec" / "Uy tin chi tra") de nguoi dung thay dung cai nguoi kia se thay:
 * - Tasker: diem sao + % hoan thanh cong viec, % dung gio, so viec da hoan tat;
 * - Poster: diem sao + % thanh toan dung han, thoi gian thanh toan trung binh, so viec da hoan tat.
 * Chi dung du lieu that (bo cac dong mock cua bo thiet ke: khach thue lai, khieu nai 90 ngay, phi nen tang, huy muon,
 * khieu nai dang mo). Chua co sao + chua co viec hoan tat -> 1 khoi icon + 2 dong (thay vi nhieu dong chu xam xep chong).
 * Nut "Xem ho so" o goc phai tieu de (giong the Thong bao) mo tab "... thay gi" cua trang Ho so (location.state.tab).
 */
export function ReputationCard({ role }: { role: 'tasker' | 'poster' }) {
  const navigate = useNavigate()
  const [reputation, setReputation] = useState<ReputationView | null>(null)
  const [taskerPerf, setTaskerPerf] = useState<TaskerPerformance | null>(null)
  const [posterPerf, setPosterPerf] = useState<PosterPerformance | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    const perfRequest = role === 'tasker' ? getMyPerformance() : getMyPosterPerformance()
    Promise.all([getMyReputation(), perfRequest])
      .then(([rep, perf]) => {
        if (cancelled) return
        setReputation(role === 'tasker' ? rep.asTasker : rep.asPoster)
        if (role === 'tasker') setTaskerPerf(perf as TaskerPerformance)
        else setPosterPerf(perf as PosterPerformance)
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [role])

  // Loi tai: an the (khong phai thong tin bat buoc tren Tong quan) thay vi chiem cho bang thong bao loi.
  if (failed) return null

  const completedCount = role === 'tasker' ? taskerPerf?.completedCount : posterPerf?.completedCount
  const loaded = reputation != null && completedCount != null
  const hasRating = reputation != null && reputation.averageScore != null && reputation.reviewCount > 0
  const viewer = role === 'tasker' ? 'Người đăng việc' : 'Tasker'

  return (
    <Card padding="var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      {/* Tieu de + nut xem o goc phai - cung bo cuc the "Thong bao" ngay ben duoi. */}
      <div className="flex items-center justify-between gap-2">
        <div className="tc-label">{role === 'tasker' ? 'Uy tín của bạn' : 'Uy tín với Tasker'}</div>
        <Button
          variant="ghost" size="sm" iconAfter="arrow-right"
          title={`Xem hồ sơ của bạn như ${viewer.toLowerCase()} thấy`}
          onClick={() => navigate('/ho-so', { state: { tab: 'public' } })}
        >
          Xem hồ sơ
        </Button>
      </div>

      {!loaded && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-faint)' }}>Đang tải…</span>}

      {/* Chua co gi (khong sao, khong viec hoan tat): 1 khoi icon + 2 dong thay vi 3-4 dong chu xam xep chong. */}
      {loaded && completedCount === 0 && !hasRating && (
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center" style={{ width: 40, height: 40, flex: '0 0 auto', borderRadius: 'var(--r-pill)', background: 'var(--brand-tint)', color: 'var(--brand)' }}>
            <Icon name="star" size={18} />
          </span>
          <div className="flex flex-col" style={{ gap: 2, minWidth: 0 }}>
            <strong style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-title)' }}>Chưa có đánh giá</strong>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Điểm sao và chỉ số sẽ hiện sau việc hoàn tất đầu tiên.
            </span>
          </div>
        </div>
      )}

      {loaded && (completedCount > 0 || hasRating) && (
        <>
          {hasRating
            ? <TrustScore score={Math.round(reputation.averageScore! * 10) / 10} reviews={reputation.reviewCount} size="lg" />
            : <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Chưa có đánh giá</span>}
          {completedCount === 0
            ? <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Chỉ số sẽ hiện sau việc hoàn tất đầu tiên.</span>
            : (
                <div className="flex flex-col">
                  {role === 'tasker' && taskerPerf && (
                    <>
                      <DataRow label="Hoàn thành công việc" value={pct(taskerPerf.completionRatePercent)} numeric />
                      <DataRow label="Đúng giờ" value={pct(taskerPerf.onTimeRatePercent)} numeric />
                    </>
                  )}
                  {role === 'poster' && posterPerf && (
                    <>
                      <DataRow label="Thanh toán đúng hạn" value={pct(posterPerf.onTimePayoutRatePercent)} numeric />
                      <DataRow label="Thời gian thanh toán trung bình" value={posterPerf.avgPayoutHours != null ? `${posterPerf.avgPayoutHours} giờ` : '—'} numeric />
                    </>
                  )}
                  <DataRow label="Việc đã hoàn tất" value={completedCount.toLocaleString('vi-VN')} numeric style={{ borderBottom: 'none' }} />
                </div>
              )}
        </>
      )}
    </Card>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Card } from '@ds/components/core/Card'
import { Icon } from '@ds/components/core/Icon'
import { Textarea } from '@ds/components/forms/Textarea'
import { ApiError } from '../../../api/client.ts'
import { getPrivateNote, savePrivateNote } from '../../../api/chat.ts'

// Khop @Size(max = 2000) cua SavePrivateNoteRequest.java (BE).
const NOTE_MAX_LENGTH = 2000
// Tu luu sau khi ngung go chung nay ms - du ngan de khong mat chu khi roi trang, du dai de khong goi API moi phim.
const AUTOSAVE_DELAY_MS = 800

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface PrivateNoteCardProps {
  applicationId: string
  /** Hien ben trong Dialog (khong boc Card, khong tieu de) - dung o nut ghi chu cua hang icon composer, 2026-11-09. */
  embedded?: boolean
  /** Bao lai cho noi goi co ghi chu hay khong (cham tren icon) sau moi lan tai/luu thanh cong. */
  onHasNoteChange?: (hasNote: boolean) => void
}

/** "14:05" - moc luu gan nhat hien duoi o ghi chu. */
function formatSavedTime(iso: string) {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/**
 * The "Ghi chu cua ban" o rail phai khung chat (quyet dinh nguoi dung 2026-11-09): moi ben tu ghi chu
 * cho chinh minh, doi phuong khong thay, khong phai can cu khieu nai (khac noi dung chat). Tu luu khi
 * ngung go (AUTOSAVE_DELAY_MS), khi roi o nhap, va khi doi sang hoi thoai khac/roi trang - ban nhap
 * dang cho luu cua hoi thoai cu luon duoc gui di truoc khi tai ghi chu cua hoi thoai moi.
 */
export function PrivateNoteCard({ applicationId, embedded, onHasNoteChange }: PrivateNoteCardProps) {
  const [content, setContent] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [savedAt, setSavedAt] = useState<string | null>(null)

  // Ban nhap chua luu (gan kem applicationId cua no) - dung de flush khi doi hoi thoai/unmount, khong phu thuoc state da doi.
  const pendingRef = useRef<{ applicationId: string; content: string } | null>(null)
  const timerRef = useRef<number | null>(null)
  // Noi dung da luu tren server - bo qua lan luu khong doi gi (vd blur ngay sau khi tu luu xong).
  const lastSavedRef = useRef('')
  // Hoi thoai DANG hien - flush() co the chay tu closure cu (hen gio, cleanup), nen so qua ref de ket qua
  // luu cua hoi thoai cu khong ghi de trang thai "Da luu" cua hoi thoai moi.
  const currentIdRef = useRef(applicationId)

  /** Gui ban nhap dang cho (neu co) len server ngay, huy hen gio tu luu. */
  const flush = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    if (pending.applicationId === currentIdRef.current && pending.content.trim() === lastSavedRef.current) return
    if (pending.applicationId === currentIdRef.current) setSaveState('saving')
    savePrivateNote(pending.applicationId, pending.content)
      .then((response) => {
        // Luu muon luc dong hop thoai (unmount) van di qua day vi currentIdRef chua doi - cham tren icon van cap nhat dung.
        if (pending.applicationId !== currentIdRef.current) return
        lastSavedRef.current = response.content
        setSavedAt(response.updatedAt)
        setSaveState('saved')
        onHasNoteChange?.(response.content.length > 0)
      })
      .catch(() => {
        if (pending.applicationId !== currentIdRef.current) return
        // Tra lai ban nhap de lan go/blur ke tiep thu luu lai, khong mat chu.
        pendingRef.current = pendingRef.current ?? pending
        setSaveState('error')
      })
  }

  // Tai ghi chu moi lan doi hoi thoai; cleanup flush ban nhap cua hoi thoai cu truoc khi doi.
  useEffect(() => {
    let live = true
    currentIdRef.current = applicationId
    setLoaded(false)
    setLoadError('')
    setContent('')
    setSavedAt(null)
    setSaveState('idle')
    lastSavedRef.current = ''
    getPrivateNote(applicationId)
      .then((note) => {
        if (!live) return
        setContent(note.content)
        setSavedAt(note.updatedAt)
        lastSavedRef.current = note.content
        setLoaded(true)
        onHasNoteChange?.(note.content.length > 0)
      })
      .catch((error) => {
        if (!live) return
        setLoadError(error instanceof ApiError ? error.message : 'Không tải được ghi chú.')
      })
    return () => {
      live = false
      flush()
    }
    // flush doc hoi thoai qua pendingRef/currentIdRef, khong can them dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId])

  /** Cap nhat o nhap va hen gio tu luu lai tu dau. */
  const handleChange = (value: string) => {
    setContent(value)
    pendingRef.current = { applicationId, content: value }
    if (timerRef.current != null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(flush, AUTOSAVE_DELAY_MS)
  }

  const statusText = saveState === 'saving'
    ? 'Đang lưu…'
    : saveState === 'error'
      ? 'Lưu thất bại, sẽ thử lại khi bạn gõ tiếp'
      : savedAt
        ? `Đã lưu lúc ${formatSavedTime(savedAt)}`
        : 'Tự lưu khi bạn ngừng gõ'

  const body = (
    <>
      {!embedded && (
        <div className="flex items-center gap-2" style={{ marginBottom: 'var(--sp-1)' }}>
          <Icon name="notebook-pen" size={16} style={{ color: 'var(--teal-700)' }} />
          <strong style={{ fontSize: 'var(--fs-body)', color: 'var(--text-title)' }}>Ghi chú của bạn</strong>
        </div>
      )}
      <p className="flex items-center gap-1" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: 'var(--sp-3)' }}>
        <Icon name="lock" size={12} />
        Chỉ mình bạn thấy, không dùng làm căn cứ khiếu nại.
      </p>
      {loadError ? (
        <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--danger)' }}>{loadError}</p>
      ) : (
        <>
          <Textarea
            rows={4}
            value={content}
            maxLength={NOTE_MAX_LENGTH}
            disabled={!loaded}
            placeholder={loaded ? 'Ví dụ: mã cổng, chỗ đậu xe, dụng cụ cần mang…' : 'Đang tải…'}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={flush}
            aria-label="Ghi chú riêng cho hội thoại này"
            style={{ resize: 'vertical' }}
          />
          <div className="flex items-center justify-between gap-2" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--fs-xs)' }}>
            <span style={{ color: saveState === 'error' ? 'var(--danger)' : 'var(--text-muted)' }}>{statusText}</span>
            <span className="tc-num" style={{ color: 'var(--text-muted)' }}>{content.length}/{NOTE_MAX_LENGTH}</span>
          </div>
        </>
      )}
    </>
  )

  return embedded ? body : <Card padding="var(--sp-5)">{body}</Card>
}

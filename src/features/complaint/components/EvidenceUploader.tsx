import { useRef } from 'react'
import { Icon } from '@ds/components/core/Icon'
import { IconButton } from '@ds/components/core/IconButton'

export interface EvidenceFile {
  id: string
  file: File
  previewUrl: string
  kind: 'IMAGE' | 'VIDEO'
}

interface EvidenceUploaderProps {
  files: EvidenceFile[]
  onChange: (files: EvidenceFile[]) => void
  disabled?: boolean
  /** Toi da bao nhieu tep tong cong (anh+video) - khop gioi han 8 tep/khieu nai o backend, xem CPL_MAX_ATTACHMENTS_EXCEEDED. */
  maxFiles?: number
}

/**
 * Luoi chung cu 4 cot cho man "Gửi khiếu nại" (screen 02) - anh + video, moi o co nut xoa rieng,
 * o cuoi la nut "them" khi chua dat maxFiles. KHONG sua FileDropzone.tsx (chi nhan 1 file, dung
 * o nhieu man khac nhu avatar/KYC/chung chi) de tranh anh huong nhung noi do - component rieng,
 * chi dung cho khieu nai. Component CHI giu File[] trong tay, upload thuc su (presign + PUT S3)
 * do trang goi lam khi bam "Gửi khiếu nại" (xem KhieuNaiMoiPage.tsx).
 */
export function EvidenceUploader({ files, onChange, disabled, maxFiles = 8 }: EvidenceUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const remaining = maxFiles - files.length
    const next: EvidenceFile[] = Array.from(fileList)
      .slice(0, Math.max(0, remaining))
      .map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        kind: file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE',
      }))
    onChange([...files, ...next])
  }

  const handleRemove = (id: string) => {
    const target = files.find((f) => f.id === id)
    if (target) URL.revokeObjectURL(target.previewUrl)
    onChange(files.filter((f) => f.id !== id))
  }

  // Chua co tep nao: 1 o tha/chon to chiem gan het panel thay vi 1 o nho trong luoi 4 cot (de
  // bam cho thuan tien hon, nhat la tren dialog "Dinh kem anh/video" vua gui kem tin nhan).
  if (files.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="tc-press flex flex-col items-center justify-center gap-2"
          style={{
            width: '100%', minHeight: 160, borderRadius: 'var(--r-md)', border: 'var(--bw) dashed var(--teal-300)',
            background: 'var(--bg-section)', color: 'var(--teal-700)', cursor: disabled ? 'default' : 'pointer',
            opacity: disabled ? 0.6 : 1,
          }}
        >
          <Icon name="plus" size={28} />
          <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)' }}>Thêm tệp</span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            Ảnh hoặc video làm bằng chứng, tối đa {maxFiles} tệp.
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => { handleFilesSelected(e.target.files); e.target.value = '' }}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--sp-3)' }}>
        {files.map((item) => (
          <div
            key={item.id}
            style={{
              position: 'relative', aspectRatio: '4 / 3', borderRadius: 'var(--r-md)', overflow: 'hidden',
              border: 'var(--bw-hair) solid var(--border-subtle)', background: 'var(--bg-section)',
            }}
          >
            {item.kind === 'IMAGE' ? (
              <img src={item.previewUrl} alt={item.file.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <video src={item.previewUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted />
            )}
            {item.kind === 'VIDEO' && (
              <Icon
                name="play-circle"
                size={28}
                style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', color: '#fff' }}
              />
            )}
            <div style={{ position: 'absolute', top: 4, right: 4 }}>
              <IconButton
                icon="x"
                size="sm"
                label="Xoá tệp này"
                title="Xoá tệp này"
                onClick={() => handleRemove(item.id)}
                disabled={disabled}
                style={{ background: 'rgba(4,37,34,.6)', color: '#fff' }}
              />
            </div>
          </div>
        ))}
        {files.length < maxFiles && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="tc-press flex flex-col items-center justify-center gap-1"
            style={{
              aspectRatio: '4 / 3', borderRadius: 'var(--r-md)', border: 'var(--bw) dashed var(--teal-300)',
              background: 'var(--bg-section)', color: 'var(--teal-700)', cursor: disabled ? 'default' : 'pointer',
              opacity: disabled ? 0.6 : 1,
            }}
          >
            <Icon name="plus" size={20} />
            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)' }}>Thêm tệp</span>
          </button>
        )}
      </div>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
        Ảnh hoặc video làm bằng chứng, tối đa {maxFiles} tệp.
      </span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => { handleFilesSelected(e.target.files); e.target.value = '' }}
      />
    </div>
  )
}

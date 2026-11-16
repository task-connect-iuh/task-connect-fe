// Cac moc cong them nhanh, don vi nghin dong (khop don vi cua o nhap "nghin d").
const QUICK_AMOUNTS_THOUSAND = [10, 50, 100, 200]

interface QuickAmountChipsProps {
  /** Gia tri hien tai cua o nhap, don vi nghin dong (chuoi chu so, rong neu chua nhap). */
  value: string
  /** Nhan gia tri moi (chuoi chu so) sau khi cong them mot moc. */
  onChange: (value: string) => void
  disabled?: boolean
}

/**
 * Nhom nut chon nhanh "+10.000 / +50.000 / +100.000 / +200.000" dat duoi o nhap tien (don vi nghin dong),
 * ve thanh MOT khoi lien (segmented control) chung vien, cac nut ngan nhau bang vach 1px, khong
 * xuong dong: moi lan bam CONG THEM moc do vao gia tri dang nhap, khong ghi de.
 */
export function QuickAmountChips({ value, onChange, disabled }: QuickAmountChipsProps) {
  return (
    <div
      role="group" aria-label="Chọn nhanh số tiền"
      className="flex overflow-hidden"
      style={{
        marginTop: 'var(--sp-2)', width: '100%',
        border: 'var(--bw) solid var(--border)', borderRadius: 'var(--r-md)',
        background: 'var(--surface-card)', opacity: disabled ? 0.6 : 1,
      }}
    >
      {QUICK_AMOUNTS_THOUSAND.map((k, i) => (
        <button
          key={k} type="button" disabled={disabled}
          onClick={() => onChange(String((Number(value) || 0) + k))}
          className="flex-1 hover:bg-[var(--brand-tint)] active:translate-y-px disabled:cursor-not-allowed"
          style={{
            minHeight: 36, whiteSpace: 'nowrap', cursor: disabled ? 'not-allowed' : 'pointer',
            fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-link)',
            borderLeft: i === 0 ? 'none' : 'var(--bw-hair) solid var(--border)',
            transition: 'background var(--dur-fast) var(--ease)',
          }}
        >
          {`+${(k * 1000).toLocaleString('vi-VN')}`}
        </button>
      ))}
    </div>
  )
}

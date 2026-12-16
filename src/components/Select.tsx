import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '@ds/components/core/Icon'

export interface SelectOption { value: string; label: string }

/** Doi tuong giong ChangeEvent<HTMLSelectElement> o muc cac noi goi can dung: chi doc e.target.value. */
export interface SelectChangeEvent { target: { value: string }; currentTarget: { value: string } }

interface SelectProps {
  /** Chuoi hoac cap {value,label} - cung kieu voi Select cua @ds. */
  options?: Array<string | SelectOption>
  value?: string
  onChange?: (event: SelectChangeEvent) => void
  disabled?: boolean
  error?: boolean
  /**
   * 'sm' (them 2026-11-04): ban gon cao 36px, chu --fs-sm, bo pill - cung kich thuoc voi Chip de dat canh
   * Chip trong 1 hang loc ma khong lech chieu cao (vd hang loc thong bao). Mac dinh 'md' giu nguyen nhu cu.
   */
  size?: 'md' | 'sm'
  style?: CSSProperties
  id?: string
  name?: string
  'aria-label'?: string
}

const PANEL_MAX_HEIGHT = 288
const PANEL_GAP = 6

/**
 * Dropdown tuy bien thay cho <select> mac dinh cua trinh duyet. Component dung chung, khong thuoc
 * @ds (Select cua @ds la <select> goc, chi doc) - GIU NGUYEN API cua no (options, value,
 * onChange(e.target.value), disabled, error, style) nen chi can doi dong import o noi goi.
 *
 * Nut kich hoat co vien brand + chevron lat len khi mo; danh sach la card bo tron noi (portal ra
 * document.body, position: fixed) nen khong bi cat boi dialog/card co overflow hidden; muc dang chon
 * to nen brand-tint + dau tick. Ho tro ban phim: mui ten / Home / End / Enter / Space / Esc / go chu
 * cai dau; dong khi bam ra ngoai, cuon trang hoac doi kich thuoc cua so. Tu lat len tren khi duoi het cho.
 */
export function Select({ options = [], value, onChange, disabled, error, size = 'md', style, id, name, 'aria-label': ariaLabel }: SelectProps) {
  const compact = size === 'sm'
  const items = useMemo<SelectOption[]>(
    () => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
    [options],
  )
  const selectedIndex = items.findIndex((o) => o.value === (value ?? ''))
  const selected = selectedIndex >= 0 ? items[selectedIndex] : undefined

  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [focus, setFocus] = useState(false)
  const [rect, setRect] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const typeahead = useRef({ text: '', timer: 0 })
  const listboxId = useId()

  /** Tinh vi tri panel theo trigger: mac dinh mo xuong, khong du cho ma phia tren rong hon thi lat len. */
  const place = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - PANEL_GAP - 12
    const above = r.top - PANEL_GAP - 12
    const flip = below < Math.min(PANEL_MAX_HEIGHT, items.length * 44 + 12) && above > below
    setRect(flip
      ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + PANEL_GAP, maxHeight: Math.min(PANEL_MAX_HEIGHT, above) }
      : { left: r.left, width: r.width, top: r.bottom + PANEL_GAP, maxHeight: Math.min(PANEL_MAX_HEIGHT, below) })
  }, [items.length])

  const openPanel = () => {
    if (disabled) return
    place()
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }
  const closePanel = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }, [])
  const choose = (index: number) => {
    const item = items[index]
    if (!item) return
    if (item.value !== (value ?? '')) onChange?.({ target: { value: item.value }, currentTarget: { value: item.value } })
    closePanel(true)
  }

  // Dong khi bam ra ngoai (ca trigger lan panel deu khong tinh la ngoai), cuon trang hay resize.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return
      setOpen(false)
    }
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return
      place()
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  // Cuon muc dang active vao vung nhin khi di chuyen bang ban phim.
  useLayoutEffect(() => {
    if (!open || activeIndex < 0) return
    panelRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex, rect])

  const moveActive = (delta: number) =>
    setActiveIndex((i) => (items.length === 0 ? -1 : (Math.max(i, 0) + delta + items.length) % items.length))

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openPanel() }
      return
    }
    switch (e.key) {
      case 'Escape': e.preventDefault(); e.stopPropagation(); closePanel(true); break
      case 'Tab': setOpen(false); break
      case 'ArrowDown': e.preventDefault(); moveActive(1); break
      case 'ArrowUp': e.preventDefault(); moveActive(-1); break
      case 'Home': e.preventDefault(); setActiveIndex(0); break
      case 'End': e.preventDefault(); setActiveIndex(items.length - 1); break
      case 'Enter':
      case ' ': e.preventDefault(); choose(activeIndex); break
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          // Go chu cai: nhay toi muc co nhan bat dau bang chuoi vua go (reset sau 600ms).
          const ta = typeahead.current
          window.clearTimeout(ta.timer)
          ta.text += e.key.toLowerCase()
          ta.timer = window.setTimeout(() => { ta.text = '' }, 600)
          const hit = items.findIndex((o) => o.label.toLowerCase().startsWith(ta.text))
          if (hit >= 0) setActiveIndex(hit)
        }
    }
  }

  const borderColor = error ? 'var(--danger)' : open || focus ? 'var(--border-brand)' : 'var(--border)'

  return (
    <div style={{ position: 'relative', width: '100%', ...style }}>
      <button
        ref={triggerRef} type="button" id={id} disabled={disabled}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel} aria-invalid={error || undefined}
        onClick={() => (open ? closePanel(false) : openPanel())}
        onKeyDown={handleKeyDown}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        className="tc-press flex items-center justify-between gap-2"
        style={{
          width: '100%', minHeight: compact ? 'var(--control-h-sm)' : 'var(--control-h)',
          padding: compact ? '0 10px 0 14px' : '0 14px 0 var(--sp-4)', textAlign: 'left',
          background: 'var(--surface-card)', border: `var(--bw) solid ${borderColor}`,
          borderRadius: compact ? 'var(--r-pill)' : 'var(--r-md)',
          color: selected && selected.value !== '' ? 'var(--text-title)' : 'var(--text-body)',
          fontSize: compact ? 'var(--fs-sm)' : 'var(--fs-body)', fontFamily: 'var(--font-core)', fontWeight: 'var(--fw-semibold)',
          cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1, outline: 'none',
          transition: 'border-color var(--dur-fast) var(--ease)',
        }}
      >
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected?.label ?? ''}
        </span>
        <Icon
          name="chevron-down" size={compact ? 16 : 18}
          style={{
            flexShrink: 0, color: 'var(--text-muted)', transition: 'transform var(--dur-fast) var(--ease)',
            transform: open ? 'rotate(180deg)' : 'none',
          }}
        />
      </button>
      {name && <input type="hidden" name={name} value={value ?? ''} />}

      {open && rect && createPortal(
        <div
          ref={panelRef} id={listboxId} role="listbox" aria-label={ariaLabel}
          // Chan noi bot ra cay React cha (portal van noi bot qua React tree) de dialog bao ngoai khong coi la click "ngoai".
          onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed', zIndex: 100, left: rect.left, top: rect.top, bottom: rect.bottom,
            minWidth: rect.width, maxWidth: 'min(360px, calc(100vw - 24px))', maxHeight: rect.maxHeight, overflowY: 'auto',
            padding: 6, background: 'var(--surface-card)', border: 'var(--bw) solid var(--border)',
            borderRadius: 'var(--r-lg)', boxShadow: 'var(--shadow-overlay)',
          }}
        >
          {items.map((o, i) => {
            const isSelected = i === selectedIndex
            return (
              <div
                key={o.value} role="option" aria-selected={isSelected} data-index={i}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => choose(i)}
                className="flex items-center justify-between gap-3"
                style={{
                  minHeight: 40, padding: '8px 12px', borderRadius: 'var(--r-md)', cursor: 'pointer',
                  fontSize: 'var(--fs-body)', fontFamily: 'var(--font-core)',
                  fontWeight: isSelected ? 'var(--fw-bold)' : 'var(--fw-regular)',
                  color: isSelected ? 'var(--text-title)' : 'var(--text-body)',
                  background: isSelected ? 'var(--brand-tint-strong)' : i === activeIndex ? 'var(--brand-tint)' : 'transparent',
                }}
              >
                <span style={{ minWidth: 0 }}>{o.label}</span>
                {isSelected && <Icon name="check" size={16} style={{ flexShrink: 0, color: 'var(--teal-600)' }} />}
              </div>
            )
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}

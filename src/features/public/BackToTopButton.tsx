import { Icon } from '@ds/components/core/Icon'
import { useScrolledPast } from './useScrollState.ts'

/**
 * Nut tron "ve dau trang" o goc duoi phai (2026-11-12, tham khao pingme.click): chi hien khi da cuon qua 600px (hien/an la
 * thay doi trang thai, dung --dur), an thi khong bam/focus duoc. Ton trong prefers-reduced-motion khi cuon len.
 */
export function BackToTopButton() {
  const visible = useScrolledPast(600)

  const onClick = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      className={`tc-back-to-top${visible ? ' is-visible' : ''}`}
      aria-label="Về đầu trang"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={onClick}
    >
      <Icon name="arrow-up" size={20} />
    </button>
  )
}

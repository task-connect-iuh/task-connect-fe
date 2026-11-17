import { useEffect, useState } from 'react'

/** True khi trang da cuon qua `threshold` px - dung doi trang thai header noi va hien nut ve dau trang. Listener passive. */
export function useScrolledPast(threshold: number) {
  const [past, setPast] = useState(() => typeof window !== 'undefined' && window.scrollY > threshold)

  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > threshold)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])

  return past
}

/**
 * Scroll-spy: tra ve id cua section dang nam o vung giua man hinh (null neu khong co section nao) - de to sang muc menu
 * tuong ung. Dung IntersectionObserver voi dai quan sat hep o giua viewport (rootMargin -45%/-50%) nen chi 1 section
 * "thang" tai mot thoi diem, khong phai tinh toa do moi lan cuon.
 */
export function useScrollSpy(ids: string[]) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const key = ids.join('|')

  useEffect(() => {
    const elements = key.split('|').map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null)
    if (elements.length === 0) return
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
      if (visible.length > 0) setActiveId(visible[0].target.id)
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 })
    elements.forEach((el) => observer.observe(el))
    // Cuon len tren cung (hero) thi khong muc nao sang.
    const onScroll = () => { if (window.scrollY < 80) setActiveId(null) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { observer.disconnect(); window.removeEventListener('scroll', onScroll) }
  }, [key])

  return activeId
}

/** Cuon toi section theo id, ton trong prefers-reduced-motion (tat cuon muot), cap nhat hash ma khong them lich su. */
export function scrollToSection(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  window.history.replaceState(null, '', `#${id}`)
}

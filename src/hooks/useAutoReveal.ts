import { useEffect, useRef } from 'react'

/**
 * Tu dong gan hieu ung xuat hien (scroll-reveal) cho cac section chinh ben trong mot vung noi dung,
 * de moi trang boc AppShell deu co hieu ung ma khong phai boc tay tung section bang RevealSection.
 * Bam dung 20-design-system.md: opacity 0->1 + translateY nho, --dur-slow / --ease-out, chay dung
 * mot lan, kich hoat bang IntersectionObserver nguong 0.15, stagger toi da 80ms giua cac section
 * vao viewport cung luc, tat hoan toan khi prefers-reduced-motion.
 *
 * Cach chon "section chinh": cac con truc tiep cua vung noi dung; neu chi co 1 con thi di xuong tiep
 * (khung bao ngoai). Mot cot cao hon man hinh (vd cot noi dung chinh trong luoi 2 cot) duoc tach
 * tiep thanh tung khoi con de khoi nao vao viewport khoi do moi hien. Phan tu fixed/absolute
 * (dialog render tai cho, popover) va moi vung danh dau data-reveal="off" (vd khung chat) bi bo qua.
 *
 * Noi dung xuat hien muon (sau khi tai xong du lieu) ma da nam trong viewport va qua khoi giai doan
 * vao trang thi hien ngay, khong animate - dung quy dinh "cho nao nguoi dung dang cho so lieu thi
 * noi dung hien ngay". Sau khi animate xong, class duoc go bo de phan tu khong con transform (tranh
 * lam lech vi tri cac phan tu position: fixed long ben trong).
 */
export function useAutoReveal<T extends HTMLElement = HTMLDivElement>(enabled = true) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const root = ref.current
    if (!enabled || !root) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    /** Khoang thoi gian dau trang (ms) ma noi dung moi chen vao van duoc tinh la "vao trang". */
    const ENTRANCE_WINDOW_MS = 1000
    /** Khoang tre giua 2 section vao viewport cung luc - tran 80ms theo DS. */
    const STAGGER_MS = 80
    /** So section toi da duoc stagger trong mot dot, phan con lai hien cung luc voi section cuoi. */
    const STAGGER_MAX_STEPS = 4
    /** Do sau toi da khi di xuong tim section, tranh duyet sau vao cay DOM lon. */
    const MAX_DEPTH = 4

    const mountedAt = performance.now()
    const seen = new WeakSet<Element>()
    const pending = new Set<HTMLElement>()
    const timers = new Set<number>()

    /** Go class reveal sau khi animate xong, tra phan tu ve trang thai binh thuong. */
    const finish = (el: HTMLElement) => {
      el.classList.remove('tc-reveal', 'is-revealed')
      el.style.removeProperty('transition-delay')
    }

    /** Bat dau animate mot phan tu voi do tre stagger cho truoc. */
    const play = (el: HTMLElement, delay: number) => {
      pending.delete(el)
      if (delay > 0) el.style.transitionDelay = `${delay}ms`
      el.classList.add('is-revealed')
      const onEnd = (event: TransitionEvent) => {
        if (event.target !== el || event.propertyName !== 'opacity') return
        el.removeEventListener('transitionend', onEnd)
        finish(el)
      }
      el.addEventListener('transitionend', onEnd)
      // Du phong khi transitionend khong ban (phan tu bi an giua chung, tab nen...).
      const fallback = window.setTimeout(() => {
        el.removeEventListener('transitionend', onEnd)
        finish(el)
      }, delay + 700)
      timers.add(fallback)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let step = 0
        for (const entry of entries) {
          const el = entry.target as HTMLElement
          const viewportShare = entry.intersectionRect.height / window.innerHeight
          // Phan tu rat cao khong bao gio dat 15% dien tich cua chinh no - xet them 15% chieu cao man hinh.
          if (!entry.isIntersecting || (entry.intersectionRatio < 0.15 && viewportShare < 0.15)) continue
          observer.unobserve(el)
          play(el, Math.min(step, STAGGER_MAX_STEPS) * STAGGER_MS)
          step += 1
        }
      },
      { threshold: [0, 0.15] },
    )

    /** Phan tu co nen bo qua khong (dialog/popover dinh vi tuyet doi, vung tat reveal, phan tu rong). */
    const shouldSkip = (el: HTMLElement) => {
      if (el.dataset.reveal === 'off') return true
      const position = getComputedStyle(el).position
      if (position === 'fixed' || position === 'absolute') return true
      return el.offsetHeight === 0
    }

    /** Khung bo cuc thuan (khong nen, khong vien) - di xuong ben trong an toan, khong lam "vo" mot Card. */
    const isLayoutWrapper = (el: HTMLElement) => {
      const style = getComputedStyle(el)
      return parseFloat(style.borderTopWidth) === 0 && style.backgroundColor === 'rgba(0, 0, 0, 0)'
    }

    /** Thu thap cac section chinh theo quy tac mo ta o dau file. */
    const collect = (): HTMLElement[] => {
      const result: HTMLElement[] = []
      const walk = (parent: Element, depth: number) => {
        const visible = Array.from(parent.children)
          .filter((c): c is HTMLElement => c instanceof HTMLElement)
          .filter((c) => !shouldSkip(c))
        for (const child of visible) {
          const tall = child.offsetHeight > window.innerHeight * 1.2
          const descend = depth < MAX_DEPTH
            && !seen.has(child)
            && child.children.length > 0
            && (visible.length === 1 || tall)
            && isLayoutWrapper(child)
          if (descend) walk(child, depth + 1)
          else result.push(child)
        }
      }
      walk(root, 0)
      return result
    }

    /** Quet tim section moi va dang ky hieu ung cho chung. */
    const scan = () => {
      const inEntrance = performance.now() - mountedAt < ENTRANCE_WINDOW_MS
      for (const el of collect()) {
        if (seen.has(el)) continue
        seen.add(el)
        if (!inEntrance && el.getBoundingClientRect().top < window.innerHeight) continue
        el.classList.add('tc-reveal')
        pending.add(el)
        observer.observe(el)
      }
    }

    scan()

    let frame = 0
    const mutationObserver = new MutationObserver(() => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        scan()
      })
    })
    mutationObserver.observe(root, { childList: true, subtree: true })

    return () => {
      observer.disconnect()
      mutationObserver.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
      timers.forEach((t) => window.clearTimeout(t))
      // Khong de phan tu nao bi ket o trang thai vo hinh khi effect bi go (StrictMode, doi trang).
      pending.forEach(finish)
      pending.clear()
    }
  }, [enabled])

  return ref
}

'use client'

import { useEffect, useRef, type ReactNode } from 'react'

// The Studio stills and tap interaction are server rendered. Start the
// scroll-linked projection only for people who allow motion.
export default function StudioScene({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let release: (() => void) | undefined
    let revision = 0
    function refresh() {
      const id = ++revision
      release?.()
      release = undefined
      if (!root || reduced.matches) return
      const el = root
      void import('./studio-motion').then(({ mountStudio }) => {
        if (id === revision) release = mountStudio(el)
      }).catch(() => { /* The native checkbox remains usable offline. */ })
    }
    // The checkbox opens the entire sheet before motion loads and with
    // reduced motion. Keep the answer visible on a direct activation too.
    const tap = root.querySelector('input')!
    const tip = root.querySelector<HTMLElement>('[data-part="tip"]')!
    const showAnswer = () => {
      if (root.dataset.renderer || !tap.checked || !matchMedia('(max-width: 820px)').matches) return
      if (tip.getBoundingClientRect().bottom > window.innerHeight) {
        tip.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      }
    }
    tap.addEventListener('change', showAnswer)
    refresh()
    reduced.addEventListener('change', refresh)
    return () => {
      revision++
      tap.removeEventListener('change', showAnswer)
      reduced.removeEventListener('change', refresh)
      release?.()
    }
  }, [])
  return <div ref={ref} data-studio="order">{children}</div>
}

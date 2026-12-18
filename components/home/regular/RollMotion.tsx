'use client'

import { useEffect, useRef, type ReactNode } from 'react'

// Without the enhancement the same native radio group drives the Studio screens.
type Props = {children: ReactNode, studio: string, slots: number[][], cuts?: string}
export default function RollMotion({children, studio, slots, cuts}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current!
    // A label click focuses its radio, and native focus scrolls that radio
    // into view. Check it here instead. Move focus only if a keyboard user
    // is already in the group, so a tap shows no focus ring.
    const press = (event: MouseEvent) => {
      const label = (event.target as Element).closest<HTMLLabelElement>('label[for]')
      const input = label && root.querySelector<HTMLInputElement>('#' + label.htmlFor)
      if (!input) return
      event.preventDefault()
      if (root.contains(document.activeElement)) input.focus({preventScroll: true})
      if (input.checked) return
      input.checked = true
      input.dispatchEvent(new Event('change', {bubbles: true}))
    }
    root.addEventListener('click', press)
    const motion = matchMedia('(prefers-reduced-motion: no-preference)')
    let dispose: (() => void) | undefined
    let version = 0
    function load() {
      const id = ++version
      dispose?.()
      dispose = undefined
      if (motion.matches) void import('./roll-motion').then(({mountRoll}) => {
        if (id === version) dispose = mountRoll(root)
      }).catch(() => { /* CSS retains every stop. */ })
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      motion.addEventListener('change',load)
      load()
    }, {rootMargin:'450px'})
    observer.observe(root)
    return () => {
      version++
      root.removeEventListener('click', press)
      observer.disconnect()
      motion.removeEventListener('change',load)
      dispose?.()
    }
  }, [])
  return <div data-studio={studio} data-slots={JSON.stringify(slots)} data-cuts={cuts} ref={ref}>{children}</div>
}

'use client'

import { useEffect, useRef, useState } from 'react'
import type { AppWords, Sample } from './pro-sample'
import { DinerThanks, OwnerCompose, OwnerSent, Phone, ScreenTile, Shot } from './ProScreens'
import styles from './SimplePartner.module.css'

/**
 * Say thanks, played by the scroll (Devon, 18 Dec 2026: "automatic as the user scrolls, make it intuitive, optimise for
 * mobile"). The block pins while the reader scrolls through it, and the scroll moves the story on:
 *   1. the owner's note, with a tap on Send;  2. "Sent to …";  3. the regular's phone lights up with the thank-you.
 * Computers show both phones side by side, joined by a line the note travels along. Phones show one phone at a time:
 * the regular's phone slides in over the owner's. Three bars under the phones fill with the scroll.
 * Scroll work runs only while the block is on screen. Reduced motion shows the end, unpinned: the regular's thank-you.
 *
 * The "Came back after you said thanks" count card was removed (Devon, 18 Dec 2026). The sample is an illustration (Sample
 * Kitchen, sample names).
 */

/** Real app screens for the three steps; without them the HTML drawings play the same steps. */
export type ThanksShots = { compose: string; sent: string; thanks: string }

/** Where each step starts, as a share of the pinned scroll. The tap on Send shows just before step 2. */
const TAP_AT = 0.2
const SENT_AT = 0.3
const THANKS_AT = 0.6
/** Computers (Devon, 18 Dec 2026: "force the user to scroll past the whole sequence", then "make it scroll smoothly"): inside
 * the story the page still follows the wheel, but no faster than MAX_PX per wheel event, and for HOLD_MS after each new
 * step arrives it slows to a crawl (CRAWL_PX), never a stop. A hard flick plays every step instead of jumping past; a
 * normal scroll feels unchanged. */
const MAX_PX = 26
const HOLD_MS = 600
const CRAWL_PX = 3
/** How far above and below the pinned stretch the speed limit starts, so a flick slows before the story begins. */
const LEAD_PX = 400

function Frame({ real, children }: { real: boolean; children: React.ReactNode }) {
  return real ? <ScreenTile>{children}</ScreenTile> : <Phone>{children}</Phone>
}

export default function SayThanksDemo({ w, s, caption, claim, countNote, shots, stat }: {
  w: AppWords; s: Sample; caption: string; shots?: ThanksShots
  /** The line the count proves, set as the block's headline (Devon, 18 Dec 2026). */
  claim?: string
  /** What the count is, under it (Devon, 18 Dec 2026, option A). */
  countNote?: string
  /** A sourced line under the claim (Devon, 18 Dec 2026: recognised guests are likelier to come back). */
  stat?: React.ReactNode
}) {
  const [step, setStep] = useState(0)
  const [tap, setTap] = useState(false)
  const [still, setStill] = useState(false)
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setStill(reduce.matches)
    apply()
    reduce.addEventListener('change', apply)
    return () => reduce.removeEventListener('change', apply)
  }, [])

  // Scroll progress through the pinned block, read once a frame and only while the block is on screen.
  useEffect(() => {
    const el = trackRef.current
    if (!el || still) return
    let frame = 0
    const read = () => {
      frame = 0
      const r = el.getBoundingClientRect()
      const span = r.height - innerHeight
      const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 1
      el.style.setProperty('--p', p.toFixed(3))
      el.style.setProperty('--t', Math.min(1, Math.max(0, (p - SENT_AT) / (THANKS_AT - SENT_AT))).toFixed(3))
      setStep(p >= THANKS_AT ? 2 : p >= SENT_AT ? 1 : 0)
      setTap(p >= TAP_AT && p < SENT_AT)
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(read) }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); read() }
      else { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll) }
    })
    io.observe(el)
    return () => { io.disconnect(); removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); cancelAnimationFrame(frame) }
  }, [still])

  // The speed limit (see MAX_PX). Touch screens keep plain scrolling; keys move one step; the scrollbar and links go anywhere.
  useEffect(() => {
    const el = trackRef.current
    if (!el || still) return
    const fine = matchMedia('(pointer: fine)')
    let holdUntil = 0
    let last = -1
    const geo = () => ({ top: el.getBoundingClientRect().top + scrollY, span: el.offsetHeight - innerHeight })
    const stepAt = (y: number) => { const { top, span } = geo(); const p = (y - top) / span; return p >= THANKS_AT ? 2 : p >= SENT_AT ? 1 : 0 }
    const near = (y: number) => { const { top, span } = geo(); return y > top - LEAD_PX && y < top + span + LEAD_PX }
    const onWheel = (e: WheelEvent) => {
      if (!fine.matches || e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return
      const y = scrollY
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      if (!near(y) && !near(y + d)) { last = -1; return }
      e.preventDefault()
      const now = performance.now()
      const cap = now < holdUntil ? CRAWL_PX : MAX_PX
      const ny = y + Math.max(-cap, Math.min(cap, d))
      const { top, span } = geo()
      const inside = ny > top && ny < top + span
      const i = stepAt(ny)
      if (inside && last !== -1 && i !== last) holdUntil = now + HOLD_MS
      last = inside ? i : -1
      scrollTo({ top: ny, behavior: 'instant' })
    }
    const KEYS: Record<string, 1 | -1> = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 }
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (!fine.matches || e.altKey || e.ctrlKey || e.metaKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName)))) return
      const dir = e.key === ' ' && e.shiftKey ? -1 : KEYS[e.key]
      const { top, span } = geo(); const y = scrollY
      if (!dir || y < top - 2 || y > top + span + 2) return
      const i = stepAt(y) + dir
      if (i < 0 || i > 2) return
      e.preventDefault()
      scrollTo({ top: Math.round(top + span * [0.12, 0.45, 0.8][i]), behavior: 'smooth' })
    }
    const on = () => { addEventListener('wheel', onWheel, { passive: false }); addEventListener('keydown', onKey) }
    const off = () => { removeEventListener('wheel', onWheel); removeEventListener('keydown', onKey) }
    // Listen only while the block is within a screen of the viewport, so the rest of the page scrolls untouched.
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? on() : off()), { rootMargin: '100% 0px' })
    io.observe(el)
    return () => { io.disconnect(); off() }
  }, [still])

  const at = still ? 2 : step
  const screen = (i: 0 | 1 | 2) => shots
    ? <Shot eager src={i === 0 ? shots.compose : i === 1 ? shots.sent : shots.thanks} />
    : i === 0 ? <OwnerCompose w={w} s={s} /> : i === 1 ? <OwnerSent w={w} s={s} /> : <DinerThanks w={w} s={s} />
  const layer = (on: boolean, i: 0 | 1 | 2) => <div className={`${styles.layer} ${on ? styles.layerOn : ''}`}>{screen(i)}</div>

  return (
    <div className={styles.demoWrap}>
      <div ref={trackRef} className={`${styles.story} ${still ? styles.storyStill : ''}`} data-step={at}>
        <div className={styles.stage}>
          <div className={styles.storyPhones}>
            <div className={styles.owner}>
              <Frame real={!!shots}>
                {layer(at === 0, 0)}
                {layer(at >= 1, 1)}
                <span className={`${styles.tap} ${tap ? styles.tapOn : ''}`} aria-hidden="true" />
              </Frame>
            </div>
            <div className={styles.link} aria-hidden="true"><i /></div>
            <div className={styles.diner}>
              <Frame real={!!shots}>
                {layer(at === 2, 2)}
                <div className={styles.screenOff} />
              </Frame>
            </div>
          </div>
          <div className={styles.progress} aria-hidden="true"><i /><i /><i /></div>
        </div>
      </div>
      <div className={styles.demoFoot}>
        {claim ? <p className={styles.footClaim}>{claim}</p> : null}
        {countNote ? <p className={styles.countNote}>{countNote}</p> : null}
        {stat}
        <p className={styles.label}>{caption}</p>
      </div>
    </div>
  )
}

'use client'
/* eslint-disable @next/next/no-img-element -- plain <img>: the avatars are 120px WebP cut-outs. */
import { useEffect, useRef, useState } from 'react'
import styles from './MaitredCards.module.css'

/**
 * The app's Maître d' cards, rebuilt in HTML for the home page (Devon, 15 Dec 2026: "animate the crown bouncing on
 * the maitre d, and the maitre d table animating upwards and crowning you before resetting"; board in
 * analysis/website-positioning-20261215/answer-first-board). Every card shows the same dish (Devon, 15 Dec 2026:
 * "this should be all the same dish"). The avatars are cut from the site's own 04-Regulars-climb clip.
 *
 * The crown drops in when its card comes into view (~1.4 s), then hops every 3.6 s; it stays still under Reduce
 * Motion (design rules v2 B12.5/B12.6). Words come from the caller: `Agr` messages and the app's own copy.
 */

/** Adds `on` once the element is 40% in view, so the crown's drop plays where it is seen. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen] as const
}

function Crown() {
  return (
    <svg className={styles.crown} viewBox="0 0 40 30" aria-hidden="true" focusable="false">
      <path d="M3 8.5l9.2 7.3L20 3l7.8 12.8L37 8.5l-3.6 17.2H6.6z" fill="#FF9932" stroke="#FF9932" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  )
}

function Avatar({ src, initial, crown = true }: { src?: string; initial: string; crown?: boolean }) {
  return (
    <span className={styles.av}>
      {crown && <Crown />}
      {src ? <img src={src} alt="" width={120} height={120} /> : <span className={styles.initial} aria-hidden="true">{initial}</span>}
    </span>
  )
}

type AnswerProps = { label: string; dish: string; name: string; role?: string; avatar?: string; edit?: string; big?: boolean; crown?: boolean; className?: string }

/**
 * "What to order here": the dish, and the Maître d' it comes from, crown on their avatar. Drawn 1:1 with the app's
 * card (Devon, 16 Dec 2026: "whenever a maitre d's order is shown make it look 1:1 as it would on the app so it
 * becomes a recognisable format"; reference public/clips/21-Card.jpg): every size is a share of the card's width, so
 * the card keeps the app's proportions at any size. Without a `role` nobody holds the title: `name` is one line saying where
 * the order comes from, and there is no crown (Devon, 23 Dec 2026). `big` is kept for callers; it no longer changes the proportions.
 */
export function AnswerCard({ label, dish, name, role, avatar, edit, big, crown = !!role, className = '' }: AnswerProps) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <div ref={ref} className={`${styles.card} ${big ? styles.big : ''} ${className}`} data-on={seen || undefined} role="img" aria-label={`${label.replace(/[?.]$/, '')}: ${dish}. ${name}${role ? `, ${role}` : ''}`}>
      <div className={styles.in}>
        <p className={styles.label}>{label}</p>
        <p className={styles.dish}>{dish}</p>
        <div className={styles.who}>
          <Avatar src={avatar} initial={name.slice(0, 1).toUpperCase()} crown={crown} />
          <span><b>{name}</b>{role ? <small>{role}</small> : null}</span>
          <svg className={styles.info} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 11v6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><circle cx="12" cy="7.6" r="1.4" fill="currentColor" /></svg>
        </div>
        {edit && <p className={styles.edit}>{edit}</p>}
      </div>
    </div>
  )
}

type Person = { id: string; name: string; avatar: string; you?: boolean }
type RegularsProps = { label: string; days: string; people: [Person, Person, Person] }

// You starts third and comes back on more days: past the second regular, then past the holder, taking the crown.
const START = [9, 8, 7]
const STEPS: [number, (d: number[]) => number[]][] = [
  [1000, (d) => [d[0], d[1], 8]],
  [1000, (d) => [d[0], d[1], 9]],
  [1000, (d) => [d[0], d[1], 10]],
  [2800, (d) => d],
  [1400, () => START],
]

/**
 * The Regulars table: rows move with the ranks. The loop runs only while the table is on screen and starts over
 * from the top each time it comes back. Under Reduce Motion it shows the end, You first with the crown.
 */
export function RegularsClimb({ label, days, people }: RegularsProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [{ d, holder, drop }, setState] = useState({ d: START, holder: 0, drop: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    // The crown moves only when someone has strictly more days than the holder; a tie keeps it where it is.
    const show = (next: number[]) => setState((s) => {
      if (next === START) return { d: START, holder: 0, drop: s.drop }
      const top = next.indexOf(Math.max(...next))
      return next[top] > next[s.holder] ? { d: next, holder: top, drop: s.drop + 1 } : { ...s, d: next }
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    let cur = START
    const run = (k: number) => {
      const [wait, act] = STEPS[k]
      cur = act(cur)
      show(cur)
      timer = setTimeout(() => run((k + 1) % STEPS.length), wait)
    }
    const io = new IntersectionObserver(([e]) => {
      // Reduce Motion: the end, You first with the crown, set once before the table is seen.
      if (still) { setState({ d: [9, 8, 10], holder: 2, drop: 0 }); io.disconnect(); return }
      if (e.intersectionRatio >= 0.5 && !timer) timer = setTimeout(() => run(0), 700)
      else if (!e.isIntersecting) { clearTimeout(timer); timer = undefined; cur = START; show(START) }
    }, { threshold: [0, 0.5] })
    io.observe(el)
    return () => { io.disconnect(); clearTimeout(timer) }
  }, [])

  // Most days first; on a tie the holder keeps first place, then the earlier row keeps its place.
  const order = [0, 1, 2].sort((a, b) => d[b] - d[a] || Number(b === holder) - Number(a === holder) || a - b)
  const said = order.map((i) => `${people[i].name}, ${days.replace('{n}', String(d[i]))}`).join('. ')

  return (
    <div ref={ref} className={styles.regs} role="img" aria-label={`${label}. ${said}`}>
      <p className={styles.label}>{label}</p>
      <div className={styles.rows}>
        {people.map((p, i) => (
          <div key={p.id} className={styles.row} data-you={p.you || undefined} data-first={i === holder || undefined} style={{ transform: `translateY(calc(${order.indexOf(i)} * var(--rowstep)))` }}>
            <span className={styles.rank}>{order.indexOf(i) + 1}</span>
            {/* key on the drop count restarts the crown's drop when it changes hands */}
            <span className={styles.av} data-on key={i === holder ? `on-${drop}` : 'off'}><span className={styles.cw}><Crown /></span><img src={p.avatar} alt="" width={120} height={120} /></span>
            <span className={styles.name}>{p.name}</span>
            <span className={styles.days}>{days.replace('{n}', String(d[i]))}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* eslint-disable @next/next/no-img-element -- the Makan logo is a small SVG (images are unoptimised site-wide). */
import type { AppWords, Sample } from './pro-sample'
import { fill } from './pro-sample'
import styles from './SimplePartner.module.css'

/**
 * The owner and diner screens from the approved boards (own-k1, own-k2, rt-13, dash-pro), rebuilt in HTML so they stay
 * sharp at any size and change language with the page. Sizes are in em of the screen's own font size, which follows the
 * phone's width (SimplePartner.module.css .scr), so one screen reads the same in every frame. Pictures, not the page:
 * screen readers skip them (the section text says what they show) and the header ignores their dark frames.
 */

type P = { w: AppWords; s: Sample }

const Logo = ({ className = styles.logo }: { className?: string }) => <img className={className} src="/redesign/logo-orange.svg" alt="" width={66} height={20} />

/**
 * A real MakanDev screen (Devon, 17 Dec 2026: "make them 1:1 with what will show on the app"). Captured on an iPhone
 * 13 Pro Max simulator from a seeded dev venue (Sample Kitchen, sample names), 1284 x 2778, so its Phone is `tall` 844.
 * `hit` puts a real button over the screen's own orange button (the computer demo's Send and Done).
 */
export const SHOT_TALL = 844
export function Shot({ src, hit, eager = false }: { src: string; hit?: { label: string; onPress: () => void }; eager?: boolean }) {
  return (
    <>
      <img className={styles.shot} src={src} alt="" width={390} height={SHOT_TALL} loading={eager ? 'eager' : 'lazy'} decoding="async" />
      {hit ? <button type="button" className={styles.shotHit} aria-label={hit.label} onClick={hit.onPress} /> : null}
    </>
  )
}

/**
 * Part of a real screen, lifted out at its own edges onto the homepage's tile (Devon, 17 Dec 2026, audition G and J:
 * white, 28px radius, 12px padding, as "How it works"). `top` and `bottom` are rows of the 780 x 1688 capture.
 */
/** A real app capture in an iPhone frame (Devon, 18 Dec 2026: "proper iphone outline", at app size). Shows rows top to
 * bottom of the 780x1688 capture; a screen cut short of the bottom fades out below the cut. */
export function Piece({ src, top = 0, bottom = 1688, eager = false }: { src: string; top?: number; bottom?: number; eager?: boolean }) {
  return (
    <div className={`${styles.tile} ${bottom < 1688 ? styles.tileCut : ''}`} data-hx-ignore aria-hidden="true">
      <div className={styles.tileIn} style={{ aspectRatio: `780 / ${bottom - top}` }}>
        <img src={src} alt="" width={780} height={1688} loading={eager ? 'eager' : 'lazy'} decoding="async"
          style={{ marginTop: `-${(top / 7.8).toFixed(3)}%` }} />
      </div>
    </div>
  )
}

/** A whole real screen on the homepage tile, with no phone frame. `live` keeps it in the accessibility tree (the demo's Send). */
export function ScreenTile({ children, live = false }: { children: React.ReactNode; live?: boolean }) {
  return (
    <div className={`${styles.tile} ${styles.screenTile}`} data-hx-ignore aria-hidden={live ? undefined : true}>
      <div className={styles.tileIn} style={{ position: 'relative', aspectRatio: `390 / ${SHOT_TALL}` }}>{children}</div>
    </div>
  )
}

/** A drawn screen on the homepage tile (Devon, 17 Dec 2026: no phone frames, same look as the real captures).
 * `tall` is the screen's height in pt of a 390pt width. */
export function Phone({ children, tall = 800, className = '', live = false }: { children: React.ReactNode; tall?: number; className?: string; live?: boolean }) {
  return (
    <div className={`${styles.tile} ${styles.screenTile} ${className}`} data-hx-ignore aria-hidden={live ? undefined : true}>
      <div className={`${styles.tileIn} ${styles.scr}`} style={{ ['--tall' as string]: tall }}>{children}</div>
    </div>
  )
}

/** With `onSend`, Send is a real button (the computer demo); without it, a picture of one. */
export function OwnerCompose({ w, s, pressed = false, onSend }: P & { pressed?: boolean; onSend?: () => void }) {
  return (
    <div className={styles.app}>
      <div className={styles.bk}>‹</div><Logo />
      <p className={styles.t}>{fill(w.sayThanksTitle, { name: s.regular })}</p>
      <p className={styles.s}>{fill(w.cameBack, { name: s.regular })}</p>
      <div className={styles.note}>{s.note}<i /></div>
      <p className={styles.sm}>{fill(w.from, { name: s.owner, place: s.place })}</p>
      <p className={styles.sm}>{w.limitLine}</p>
      <div className={styles.grow} />
      {onSend
        ? <button type="button" className={`${styles.abtn} ${styles.live}`} onClick={onSend}>{w.send}</button>
        : <div className={`${styles.abtn} ${pressed ? styles.pressed : ''}`}>{w.send}</div>}
    </div>
  )
}

export function OwnerSent({ w, s, onDone }: P & { onDone?: () => void }) {
  return (
    <div className={`${styles.app} ${styles.ctr}`}>
      <Logo className={`${styles.logo} ${styles.logoTop}`} />
      <div className={styles.grow} />
      <p className={styles.t}>{fill(w.sentTitle, { name: s.regular })}</p>
      <p className={styles.s}>{fill(w.sentBody, { name: s.regular })}</p>
      <div className={styles.grow} />
      {onDone
        ? <button type="button" className={`${styles.abtn} ${styles.live}`} onClick={onDone}>{w.done}</button>
        : <div className={styles.abtn}>{w.done}</div>}
    </div>
  )
}

export function DinerThanks({ w, s }: P) {
  return (
    <div className={`${styles.app} ${styles.ctr}`}>
      <div className={`${styles.bk} ${styles.left}`}>‹</div>
      <div className={styles.av}>{s.owner[0]}</div>
      <p className={styles.t}>{fill(w.saysThanks, { name: s.owner })}</p>
      <p>{s.note}</p>
      <p className={`${styles.sm} ${styles.gap}`}>{fill(w.from, { name: s.owner, place: s.place })}</p>
      <div className={styles.grow} />
      <div className={`${styles.abtn} ${styles.grey}`}>{w.seeRestaurant}</div>
      <p className={styles.lnk}>{fill(w.turnOff, { place: s.place })}</p>
      <p className={styles.lnk}>{w.neverAte}</p>
    </div>
  )
}

/** The diner's phone before the thank-you arrives: Makan open, nothing new yet. */
export function DinerWaiting() {
  return <div className={`${styles.app} ${styles.ctr}`}><Logo className={`${styles.logo} ${styles.logoTop}`} /></div>
}

export function Dashboard({ w, s }: P) {
  const top = s.regulars.find(r => r.isNew) ?? s.regulars[0]
  return (
    <div className={styles.app}>
      <div className={styles.bk}>‹ <span className={styles.pill}>{w.planPro}</span></div>
      <p className={`${styles.t} ${styles.gap}`}>{s.place}</p>
      <div className={styles.pp}>{w.periods.map(p => <span key={p}>{p}</span>)}</div>
      <p className={styles.big}>{fill(w.people, { count: 42 })}</p>
      <p className={styles.s}>{w.heroThisMonth}</p>
      <p className={styles.up}>{fill(w.changeUp, { count: 9 })}</p>
      <div className={styles.bars}>{[30, 36, 33, 45, 42, 52, 49, 60, 57, 66, 70, 100].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
      <p className={styles.sec}>{w.thisMonth}</p>
      <div className={styles.row}><span>{w.regulars}</span><b>6<small>{fill(w.newRegulars, { count: 2 })}</small></b></div>
      <div className={styles.row}><span>{w.cameBackRow}</span><b>2</b></div>
      <div className={styles.row}><span>{w.eatOrYeet}<small>{fill(w.fromPicks, { count: 24 })}</small></span><b>{fill(w.inTen, { count: 7 })}</b></div>
      <div className={`${styles.abtn} ${styles.slim}`}>{fill(w.sayThanks, { name: top.name })}</div>
      <p className={styles.sec}>{w.regularsTitle}</p>
      {s.regulars.map(r => (
        <div className={styles.reg} key={r.name}>
          <span className={`${styles.a} ${r.isNew ? styles.o : ''}`}>{r.name[0]}</span>
          <span><b>{r.name}</b><small>{fill(w.visits, { username: r.username, count: r.visits })}{r.isNew ? ` · ${w.newThisWeek}` : ''}</small></span>
        </div>
      ))}
    </div>
  )
}

export function Dishes({ w, s }: P) {
  return (
    <div className={styles.app}>
      <p className={`${styles.sec} ${styles.first}`}>{w.dishesTitle}</p>
      {s.dishes.map((d, i) => (
        <div className={styles.dish} key={d.name}>
          <span>{i + 1}</span>
          <span><b>{d.name}</b><small>{fill(w.posts, { count: d.posts })}</small></span>
          <b>{fill(w.inTen, { count: d.score })}</b>
          <span className={styles.bar}><i style={{ width: `${d.score * 10}%` }} /></span>
        </div>
      ))}
      <p className={styles.sec}>{w.thisMonth}</p>
      <div className={styles.row}><span>{w.saves}</span><b>14<small>{fill(w.countUp, { count: 5 })}</small></b></div>
      <div className={styles.row}><span>{w.cravings}</span><b>9<small>{fill(w.countUp, { count: 3 })}</small></b></div>
    </div>
  )
}

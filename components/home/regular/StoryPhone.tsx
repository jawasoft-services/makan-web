/* eslint-disable @next/next/no-img-element -- Studio planes are already rendered at their display ratios. */
import type { CSSProperties } from 'react'
import RollMotion from './RollMotion'
import styles from './StoryPhone.module.css'

// One phone in the homepage story. Each stop is a whole Studio screen
// (428 × 878 pt below the 48 pt status bar). A single square plane moves
// between its real slot on each screen: [x, y, size, radius] in 428 × 926 pt.
// Native radios drive every stop with no script; RollMotion adds the motion.
export type Stop = { art: string, name: string, next: string }
export type Extra = { art: string, part: string, stop: number, box: [number, number, number, number] }
type Props = {
  id: string
  label: string
  caption: string
  stops: Stop[]
  move: { art: string, part: string, width: number, height: number }
  slots: number[][]
  extras?: Extra[]
  back?: { stop: number, to: number, name: string, box: [number, number, number, number] }
  cuts?: string
}

const pct = (value: number, of: number) => value / of * 100 + '%'

export default function StoryPhone({id, label, caption, stops, move, slots, extras = [], back, cuts}: Props) {
  const vars = Object.fromEntries(slots.flatMap(([x, y, size, radius], i) => [
    ['--x' + i, pct(x, 428)], ['--y' + i, pct(y, 926)], ['--w' + i, pct(size, 428)], ['--r' + i, radius / size * 100 + '%'],
  ])) as CSSProperties
  return <figure className={styles.example} data-nosnippet="" aria-label={caption}>
    <RollMotion studio={id} slots={slots} cuts={cuts}>
      <fieldset className={styles.device} style={vars}>
        <legend className={styles.sr}>{caption} · {label}</legend>
        {stops.map((stop, i) => <input key={i} type="radio" id={id + '-' + i} name={id} value={i}
          defaultChecked={i === 0} aria-label={stop.name} />)}
        <img className={styles.frame} src="/regular/kendal/iphone.webp" width="1066" height="2198" alt="" loading="lazy" />
        <div className={styles.screen} aria-hidden="true">
          {stops.map((stop, i) => <img key={i} data-stop={i} data-roll={stop.art.split('/').pop()!.replace(/(-en|-id)?\.webp$/, '')}
            width="428" height="878" alt="" loading="lazy" decoding="async" fetchPriority="low" src={stop.art} />)}
          <img data-move="" data-roll={move.part} width={move.width} height={move.height} alt="" loading="lazy"
            decoding="async" fetchPriority="low" src={move.art} />
          {extras.map(extra => <img key={extra.part} data-with={extra.stop} data-roll={extra.part} alt="" loading="lazy"
            width={extra.box[2]} height={extra.box[3]} src={extra.art}
            style={{left: pct(extra.box[0], 428), top: pct(extra.box[1], 926), width: pct(extra.box[2], 428)}} />)}
          <img data-roll="status" width="428" height="48" src="/regular/kendal/status.webp" alt="" loading="lazy" />
        </div>
        {stops.map((stop, i) => <label key={i} data-advance={i} htmlFor={id + '-' + ((i + 1) % stops.length)}>
          <span className={styles.sr}>{stop.next}</span>
        </label>)}
        {back && <label data-back={back.stop} htmlFor={id + '-' + back.to} style={{
          left: pct(back.box[0], 428), top: pct(back.box[1], 926), width: pct(back.box[2], 428), height: pct(back.box[3], 926),
        }}><span className={styles.sr}>{back.name}</span></label>}
      </fieldset>
    </RollMotion>
    <figcaption>{caption}</figcaption>
  </figure>
}

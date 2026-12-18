'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { clip, type ClipName } from '@/lib/clips'
import styles from './SimpleHome.module.css'

type Item = { title: string; sub: string; clip: ClipName }

const motion = () => matchMedia('(prefers-reduced-motion: reduce)')
function subscribe(update: () => void) {
  const preference = motion()
  preference.addEventListener('change', update)
  return () => preference.removeEventListener('change', update)
}

function Movie({ src, width, height }: { src: string; width: number; height: number }) {
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const player = video.current
    if (!player || !('IntersectionObserver' in window)) return
    player.muted = true
    let visible = false
    const sync = () => {
      if (!visible || document.hidden) {
        player.pause()
        return
      }
      // Leave the local still visible until a frame is playing, including when autoplay is blocked.
      if (!player.hasAttribute('src')) player.src = src
      player.play().catch(() => {})
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(player)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      player.pause()
    }
  }, [src])

  return (
    <video ref={video} className={styles.trioMedia} width={width} height={height}
      muted loop playsInline preload="none" aria-hidden="true"
      onPlaying={(event) => { event.currentTarget.dataset.ready = 'true' }}
      onError={(event) => { delete event.currentTarget.dataset.ready }}
    />
  )
}

/** The Discover clip opens in London or Bali. No visitor needs to build a map to watch it. */
export default function AppTrio({ locale, items }: { locale: string; items: Item[] }) {
  const still = useSyncExternalStore(subscribe, () => motion().matches, () => true)
  return (
    <ul className={styles.trio}>
      {items.map((item) => {
        const { src, poster, width, height } = clip(locale, item.clip)
        return (
          <li key={src}>
            <h3 className={styles.h3}>{item.title}</h3>
            <p>{item.sub}</p>
            <div className={`${styles.phone} ${styles.trioPhone}`} data-hx-ignore>
              <div className={styles.trioScr}>
                <span className={styles.island} aria-hidden="true" />
                <picture>
                  <source media="(prefers-reduced-motion: reduce)" srcSet={poster.replace(/\.jpg$/, '-end.jpg')} />
                  <img className={styles.trioMedia} src={poster} width={width} height={height} alt="" loading="lazy" decoding="async" />
                </picture>
                {!still && <Movie src={src} width={width} height={height} />}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

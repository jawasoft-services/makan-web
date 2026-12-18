'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import ShowClip from '@/components/site/ShowClip'
import { clip } from '@/lib/clips'
import type { HeroHandle } from './hero-scene'
import styles from './HeroScene.module.css'

/**
 * The hero phone's screen (Devon, 16 Dec 2026): Kendal Street Kitchen's page with Devon Makepeace's own pick.
 *
 * - Every device first paints the still (the clip's poster), so the page's largest image never waits on script.
 * - Desktop with motion: the Three.js scene (hero-scene.ts) loads after hydration and fades in over the still.
 * - Phones with motion: the video recorded from that scene, because phones never run WebGL on this site.
 * - Reduced motion, or no WebGL: the still stays.
 */
type Mode = 'still' | 'video' | 'three'

let webgl: boolean | undefined
const hasWebGL = () => {
  if (webgl === undefined) {
    try { webgl = !!document.createElement('canvas').getContext('webgl2') } catch { webgl = false }
  }
  return webgl
}
const QUERIES = ['(prefers-reduced-motion: reduce)', '(min-width: 821px)']
const subscribe = (fn: () => void) => {
  const lists = QUERIES.map((q) => matchMedia(q))
  lists.forEach((l) => l.addEventListener('change', fn))
  return () => lists.forEach((l) => l.removeEventListener('change', fn))
}
const getMode = (): Mode => {
  if (matchMedia(QUERIES[0]).matches) return 'still'
  return matchMedia(QUERIES[1]).matches && hasWebGL() ? 'three' : 'video'
}

export default function HeroScene({ locale }: { locale: string }) {
  const mode = useSyncExternalStore(subscribe, getMode, () => 'still' as Mode)
  const { poster, width, height } = clip(locale, '17-Devon-pick')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  // The hero's lifted "What to order here" card (SimpleHome .lift) shows while the phone shows that card (Devon,
  // 16 Dec 2026: picked "A pop out"): the stage carries data-card. The page holds on the card; nothing scrolls past it.
  const stage = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const host = document.querySelector<HTMLElement>('[data-stage]')
    stage.current = host
    if (!host) return
    host.toggleAttribute('data-card', mode === 'still')
    if (mode !== 'video') return
    // Phones play the video recorded from the same scene: the card types in at 3.55 s and the page resets at 11.8 s.
    const video = host.querySelector('video')
    const tick = () => host.toggleAttribute('data-card', !!video && video.currentTime >= 3.6 && video.currentTime < 11.8)
    video?.addEventListener('timeupdate', tick)
    return () => video?.removeEventListener('timeupdate', tick)
  }, [mode])

  useEffect(() => {
    const el = canvas.current
    if (mode !== 'three' || !el) return
    let handle: HeroHandle | undefined, gone = false
    // ?heroRecord leaves the loop paused for the recorder (analysis/website-positioning-20261215/hero-ksk/record.cjs).
    const record = new URLSearchParams(location.search).has('heroRecord')
    import('./hero-scene').then(({ startHeroScene }) => {
      if (gone) return
      handle = startHeroScene(el, locale === 'id' ? 'id' : 'en', () => setReady(true), record, { hold: true, onCard: (on) => stage.current?.toggleAttribute('data-card', on) })
      if (record) Object.assign(el, { heroSeek: handle.seek })
    })
    return () => { gone = true; handle?.stop(); setReady(false) }
  }, [mode, locale])

  if (mode === 'video') return <ShowClip locale={locale} name="17-Devon-pick" eager />
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- the same JPEG the video uses as its poster */}
      <img className={styles.still} src={poster} width={width} height={height} alt="" fetchPriority="high" />
      {mode === 'three' && <canvas ref={canvas} className={styles.gl} data-ready={ready || undefined} aria-hidden="true" />}
    </>
  )
}

'use client'

import { useEffect, useRef } from 'react'
import { clip, type ClipName } from '@/lib/clips'

/**
 * One muted, looping app clip, hidden from screen readers because the words beside it already say what it shows.
 *
 * Phone speed (#154): only the hero clip (`eager`) loads with the page, with its poster. Every other clip downloads
 * nothing at first: its poster is set when it comes within 600 px of the screen, and the video plays only while it is
 * on screen (preload none). Under reduced motion no clip plays; the poster stays.
 */
export default function ShowClip({ locale, name, className, eager = false, own }: {
  locale: string; name: ClipName; className?: string; eager?: boolean
  /** A recording that is not in the Makan Studio set (the partner page's real app recordings), with the same loading. */
  own?: { src: string; poster: string; width: number; height: number }
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const { src, poster, width, height } = own ?? clip(locale, name)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.muted = true // React does not always write the muted attribute; browsers only autoplay muted video.
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let onScreen = false
    const sync = () => {
      if (onScreen && !reduce.matches) video.play().catch(() => {})
      else video.pause()
    }
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      video.poster = poster
      near.disconnect()
    }, { rootMargin: '600px 0px' })
    if (!eager) near.observe(video)
    const io = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync() })
    io.observe(video)
    reduce.addEventListener('change', sync)
    return () => { near.disconnect(); io.disconnect(); reduce.removeEventListener('change', sync); video.pause() }
  }, [src, poster, eager])

  return <video ref={ref} className={className} src={src} poster={eager ? poster : undefined} width={width} height={height}
    muted loop playsInline autoPlay={eager} preload={eager ? 'auto' : 'none'} aria-hidden="true" />
}

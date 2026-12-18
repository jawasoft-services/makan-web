'use client'

import { useRef } from 'react'
import { useInView } from 'framer-motion'
import StatTicker from '@/components/StatTicker'

/**
 * One homepage traction number (Devon, 16 Dec 2026: "bring back our meal counter and add a venue counter"). It counts
 * up once when it enters view, as the old hero meal count did; an invisible copy of the final number holds the width
 * so the label never moves. `plus` marks a total rounded down, so the figure never claims more than was counted.
 */
export default function ProofCount({ value, locale, plus }: { value: number; locale: string; plus: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const tag = locale === 'id' ? 'id-ID' : 'en-GB'
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-block', fontVariantNumeric: 'tabular-nums' }}>
      <span aria-hidden style={{ visibility: 'hidden' }}>{value.toLocaleString(tag)}{plus ? '+' : ''}</span>
      <span style={{ position: 'absolute', inset: 0 }}>
        <StatTicker value={value} inView={inView} locale={tag} />{plus ? '+' : ''}
      </span>
    </span>
  )
}

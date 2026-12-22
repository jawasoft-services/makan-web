'use client'

import { useRef, useState, type FormEvent } from 'react'
import Turnstile, { resetTurnstile, TURNSTILE_SITE_KEY } from '@/components/Turnstile'

const REASONS = ['person_visible', 'wrong_or_old', 'other'] as const

/** RM21300: the link to a restaurant's full menu, and the way to report it. */
export default function FullMenuLink({ placeId, version, fromPdf, words }: {
  placeId: string
  version: string
  fromPdf: boolean
  words: { menu: string; report: string; send: string } & Record<(typeof REASONS)[number], string>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [reason, setReason] = useState<string>(REASONS[0])
  const [token, setToken] = useState('')
  const link = useRef<HTMLAnchorElement>(null)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const ok = await fetch('/api/menu-report', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ placeId, version, reason, turnstileToken: token }),
    }).then((response) => response.ok, () => false)
    setBusy(false)
    // Not sent: the form stays as it was, to press again.
    if (!ok) { setToken(''); resetTurnstile(); return }
    setSent(reason)
    link.current?.focus()
  }

  // A person in it hides the menu for everyone, unless it is the owner's own PDF: gone from this page at once too.
  if (sent === 'person_visible' && !fromPdf) return null
  return (
    <div className="pk-menu">
      <a ref={link} href={`/api/menu/${placeId}/${version}`} target="_blank" rel="noopener nofollow">{words.menu}</a>
      {sent ? null : <button type="button" aria-expanded={open} aria-controls={open ? 'report-menu' : undefined} onClick={() => setOpen(!open)}>{words.report}</button>}
      {open && !sent ? <form id="report-menu" aria-label={words.report} onSubmit={send}>
        {REASONS.map((value) => <label key={value}>
          <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} />{words[value]}
        </label>)}
        <Turnstile onToken={setToken} />
        <button type="submit" className="btn ink" disabled={busy || (Boolean(TURNSTILE_SITE_KEY) && !token)}>{words.send}</button>
      </form> : null}
    </div>
  )
}

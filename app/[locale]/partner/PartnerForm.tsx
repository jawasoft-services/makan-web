'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { localizePath } from '@/i18n/paths'
import { FIELD_MAX } from '@/lib/api-validation'
import Turnstile, { TURNSTILE_SITE_KEY, resetTurnstile } from '@/components/Turnstile'
import { track } from '@/lib/website-analytics'
import { SentTick, shakeField } from '@/components/site/formMotion'
import { isPartnerContact } from '@/lib/partner-contact'
import GetAppLink from '@/app/[locale]/claim/[token]/GetAppLink'

const fields = ['name', 'email', 'restaurant', 'city'] as const
type Field = typeof fields[number]
const isField = (s: string): s is Field => (fields as readonly string[]).includes(s)

type Piece = { text: string } | { field: Field; after: string }

/**
 * The approved sentence (Devon, 2 Dec 2026) with an empty tag where each blank goes, e.g.
 * "Hi Devon, I’m <name></name>. I run …". Each language orders the blanks itself. Punctuation straight after a
 * blank is kept with it, so a blank never wraps away from its full stop.
 */
function parseSentence(sentence: string): Piece[] {
  const pieces: Piece[] = []
  let rest = sentence
  for (;;) {
    const m = /<(\w+)><\/\1>/.exec(rest)
    if (!m || !isField(m[1])) { if (rest) pieces.push({ text: rest }); return pieces }
    if (m.index) pieces.push({ text: rest.slice(0, m.index) })
    rest = rest.slice(m.index + m[0].length)
    const after = /^[.,;:!?]*/.exec(rest)?.[0] ?? ''
    pieces.push({ field: m[1], after })
    rest = rest.slice(after.length)
  }
}

const autoCompleteFor: Record<Field, string> = { name: 'name', email: 'email', restaurant: 'organization', city: 'address-level2' }

/**
 * RM20773 enquiry form, rebuilt as a fill-in-the-blanks sentence (Devon, 2 Dec 2026). Structure follows Adrian
 * Roselli's tested accessible sentence form: real inputs in the sentence, each with its own standalone name (the
 * approved field label), autocomplete, and one list of problems at the top that takes focus on a failed send.
 * Same five fields, honeypot, Turnstile and /api/partner as before.
 */
export default function PartnerForm({ preview, urgency, whatsapp = false, handover = false }: { preview?: {
  restaurant: string
  city: string
  onEdit: (field: 'restaurant' | 'city', value: string) => void
  claim: string
  notice: string
}
  /** A reason to send now, shown beside the Send button (the For restaurants page's join-early line). */
  urgency?: string
  /** The contact blank also takes a WhatsApp number (Indonesian and Bali pages). */
  whatsapp?: boolean
  /** After sending, hand the owner to the app (claiming happens there) instead of back to the home page. */
  handover?: boolean
} = {}) {
  const t = useTranslations('Partner')
  const redesign = useTranslations('PartnerRedesign')
  const claim = useTranslations('Claim')
  const locale = useLocale()
  const [draft, setValues] = useState({ name: '', email: '', restaurant: '', city: '', message: '' })
  const values = preview ? { ...draft, restaurant: preview.restaurant, city: preview.city } : draft
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const [invalid, setInvalid] = useState<Field[]>([])
  const [turnstileToken, setTurnstileToken] = useState('')
  const successRef = useRef<HTMLHeadingElement>(null)
  // The blank whose problem is shown under the sentence: the one being fixed, else the first still wrong.
  const [active, setActive] = useState<Field | null>(null)
  const pieces = parseSentence(redesign.raw('sentence') as string)
  // Each blank's problem line; the contact blank says "email or WhatsApp" where it takes both.
  const problem = (field: Field) => whatsapp && field === 'email' ? redesign('contact_error') : t(field + 'Error')
  const order = pieces.flatMap(p => 'field' in p ? [p.field] : [])
  const firstBlank = order[0]

  useEffect(() => {
    if (status === 'success') successRef.current?.focus()
  }, [status])

  // "Get Pro free" in the hero (FindRestaurant `cta`) sends the typed restaurant name here and the owner fills the rest.
  useEffect(() => {
    if (preview || typeof window === 'undefined') return
    const take = (event: Event) => {
      const restaurant = String((event as CustomEvent<{ restaurant?: string }>).detail?.restaurant ?? '').slice(0, FIELD_MAX.restaurant)
      if (restaurant) setValues(previous => ({ ...previous, restaurant }))
      document.getElementById('partner-' + firstBlank)?.focus({ preventScroll: true })
    }
    window.addEventListener('makan:partner-signup', take)
    return () => window.removeEventListener('makan:partner-signup', take)
  }, [preview, firstBlank])

  function updateField(field: keyof typeof values, value: string) {
    if (preview && (field === 'restaurant' || field === 'city')) preview.onEdit(field, value)
    else setValues(previous => ({ ...previous, [field]: value }))
    if (isField(field) && invalid.includes(field)) setInvalid(previous => previous.filter(f => f !== field))
    setErrorMsg('')
  }

  // Return on a phone keyboard moves to the next blank instead of sending a half-filled form.
  function nextOnEnter(event: React.KeyboardEvent<HTMLInputElement>, field: Field) {
    if (event.key !== 'Enter') return
    const next = order[order.indexOf(field) + 1]
    if (!next) return
    event.preventDefault()
    document.getElementById('partner-' + next)?.focus()
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMsg('')
    const bad = order.filter(field => !values[field].trim() || (field === 'email' && !isPartnerContact(values.email, whatsapp)))
    setInvalid(bad)
    if (bad.length) {
      setActive(bad[0])
      // Each wrong blank gives a little shake, and the first one takes focus, so its problem is read out with it.
      requestAnimationFrame(() => {
        const doc = globalThis.document
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches
        bad.forEach(field => shakeField(doc?.getElementById('partner-' + field)))
        const first = doc?.getElementById('partner-' + bad[0])
        first?.focus({ preventScroll: true })
        first?.scrollIntoView?.({ block: 'center', behavior: still ? 'auto' : 'smooth' })
      })
      return
    }
    // A local rehearsal validates the same sentence without passing any
    // personal details to a server, recording analytics or sending a message.
    if (preview) {
      setStatus('success')
      return
    }
    // Turnstile mints the token a moment after load; a submit before then
    // only asks for another go rather than sending an unverifiable request.
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrorMsg(t('tryAgain'))
      return
    }
    setStatus('loading')
    const website = String(new FormData(event.currentTarget).get('website') ?? '')
    let outcome: 'success' | 'error' = 'success'
    try {
      const response = await fetch('/api/partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name.trim(),
          email: values.email.trim(),
          restaurant: values.restaurant.trim(),
          city: values.city.trim(),
          message: values.message.trim(),
          website,
          turnstileToken,
        }),
      })
      if (!response.ok) throw new Error(t('tryAgain'))
      setStatus('success')
    } catch {
      outcome = 'error'
      setStatus('error')
      setErrorMsg(t('tryAgain'))
      // Tokens are single-use: the next attempt needs a fresh one.
      setTurnstileToken('')
      resetTurnstile()
    }
    // One event per enquiry sent: its delivery result only, never what was typed.
    track('partner_form_submitted', { outcome })
  }

  if (preview && status === 'success') return (
    <div role="status" className="pt-sent">
      <h4 ref={successRef} tabIndex={-1}>{preview.notice}</h4>
      <Link className="btn or" prefetch={false} href={preview.claim}>{t('findTitle')}</Link>
    </div>
  )

  if (status === 'success') return (
    <div role="status" className="pt-sent">
      <SentTick />
      <h4 ref={successRef} tabIndex={-1}>{t('successTitle')}</h4>
      <p>{t('successBody')}</p>
      {/* Devon, 17 Dec 2026: onboard the venue there and then. The web cannot verify ownership, so the next step is the
          app, where owners claim (venue onboarding session's hand-off; the claim page's own "Get the Makan app"). */}
      {handover
        ? <GetAppLink className="btn or">{claim('getApp')}</GetAppLink>
        : <Link className="tlink" href={localizePath(locale, '/')}>{t('back')}</Link>}
    </div>
  )

  return (
    <form onSubmit={handleSubmit} method="dialog" noValidate aria-busy={status === 'loading'} className="pf">
      <p className="small" style={{ margin: '0 0 20px' }}>{redesign('required_note')}</p>
      <p className="pf-sentence">
        {pieces.map((piece, i) => {
          if ('text' in piece) return <span key={i}>{piece.text}</span>
          const field = piece.field
          const label = whatsapp && field === 'email' ? redesign('contact_label') : redesign('labels.' + field)
          // Fallback width where field-sizing is not supported; Fraunces letters average about 0.8ch.
          const width = Math.min(Math.round(Math.max(values[field].length, label.length) * 0.8) + 1, 32)
          return (
            <span className="pf-w" key={i}>
              <label className="pf-label" htmlFor={'partner-' + field}>{label}</label>
              <input
                className="pf-blank"
                id={'partner-' + field}
                name={field}
                type={field === 'email' && !whatsapp ? 'email' : 'text'}
                inputMode={field === 'email' && !whatsapp ? 'email' : undefined}
                autoCapitalize={field === 'email' ? 'none' : 'words'}
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint={field === order[order.length - 1] ? 'done' : 'next'}
                required
                aria-required="true"
                autoComplete={whatsapp && field === 'email' ? 'on' : autoCompleteFor[field]}
                maxLength={FIELD_MAX[field]}
                placeholder={label}
                style={{ width: `${width}ch` }}
                value={values[field]}
                disabled={status === 'loading'}
                onChange={event => updateField(field, event.target.value)}
                onKeyDown={event => nextOnEnter(event, field)}
                onFocus={() => setActive(field)}
                aria-invalid={invalid.includes(field)}
                aria-describedby={invalid.includes(field) ? 'partner-' + field + '-error' : undefined}
              />{piece.after}
            </span>
          )
        })}
      </p>
      {invalid.length > 0 && (() => {
        const shown = active && invalid.includes(active) ? active : invalid[0]
        return <>
          {/* What's wrong with one blank at a time, right under the sentence (approved error lines). Screen readers get
              each blank's own line as its description instead. */}
          <p className="pf-hint" aria-hidden="true" key={shown}>{problem(shown)}</p>
          {invalid.map(field => <span key={field} id={'partner-' + field + '-error'} hidden>{problem(field)}</span>)}
        </>
      })()}
      <div className="field">
        <label htmlFor="partner-message">{redesign('labels.message')}</label>
        <textarea id="partner-message" name="message" maxLength={FIELD_MAX.message} value={values.message} disabled={status === 'loading'} onChange={event => updateField('message', event.target.value)} />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="honeypot" />
      {!preview && <Turnstile onToken={setTurnstileToken} />}
      <button className="btn or" type="submit" disabled={status === 'loading'}>{status === 'loading' ? t('sending') : t('send')}</button>
      {urgency ? <p className="pf-urgency">{urgency}</p> : null}
      {errorMsg && <p role="alert" className="form-error">{errorMsg}</p>}
      <p className="small legal" style={{ marginTop: 16 }}>{t('agreement')} <Link href="/tos">{t('terms')}</Link> {t('and')} <Link href={localizePath(locale, '/privacy-policy')}>{t('privacy')}</Link>.</p>
    </form>
  )
}

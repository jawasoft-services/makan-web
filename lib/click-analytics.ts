import { redactAnalyticsUrl } from './analytics-url'

// Devon, 2 Dec 2026: record every button and link pressed on the website (cookieless, no banner).
// One delegated listener describes the pressed control by its kind, its label and, for a link, where
// it goes. Typed text and form values are never read.
export const CLICKABLE = 'a[href],button,summary,[role="button"],[role="link"],[role="tab"],input[type="submit"],input[type="button"]'

type Clickable = Pick<Element, 'tagName' | 'getAttribute' | 'textContent'> & Partial<Pick<Element, 'querySelector'>>

const clean = (text: string | null | undefined): string =>
  (text ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^a-zA-Z0-9_#./ -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64).trim()

function linkTarget(href: string, pageUrl: string): string {
  let url: URL
  try { url = new URL(href, pageUrl) } catch { return '' }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return url.protocol.replace(':', '')   // mailto/tel: never the address
  if (url.origin !== new URL(pageUrl).origin) return url.hostname
  return new URL(redactAnalyticsUrl(url.href)).pathname
}

export function describeClick(el: Clickable, pageUrl: string): { kind: string, label: string, target: string } {
  const tag = el.tagName.toLowerCase()
  const role = el.getAttribute('role')
  const kind = tag === 'a' || role === 'link' ? 'link' : role === 'tab' ? 'tab' : tag === 'summary' ? 'summary' : 'button'
  const target = tag === 'a' ? clean(linkTarget(el.getAttribute('href') ?? '', pageUrl)) : ''
  // A link to a person's page (profile, meal, invite, taste match) keeps no label: it can name them.
  const label = target.includes('redacted') ? ''
    : clean(el.getAttribute('data-analytics-label') || el.getAttribute('aria-label')
      || (tag === 'input' ? el.getAttribute('value') : el.textContent?.trim())
      || el.querySelector?.('img[alt]')?.getAttribute('alt'))   // image-only badges
  return { kind, label, target }
}

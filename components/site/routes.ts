import { localizePath } from '@/i18n/paths'
import { isIndonesianRoute, stripLocalePrefix } from '@/i18n/availability'

/**
 * Where each shell link goes (RM20773). The approved prototype folds Maître d’, Get Makan and Our story
 * into the homepage (kit.js LOCAL map: '/maitre-d' → '/#c3b', '/app' → '/#get', '/story' → '/#story');
 * every other link is its own page. Press keeps its live page (Devon).
 */
// RM20773 (Devon, 27 Nov 2026: "lets make a founder story"): Our story is its own page again, /story.
// Devon, 16 Dec 2026 ("maitre d and for restaurants should open on new screens"): Maître d’ is its own page again.
const HOME_SECTIONS: Record<string, string> = { '/app': '#get' }

export function siteHref(locale: string, path: string): string {
  const section = HOME_SECTIONS[path]
  return section ? `${localizePath(locale, '/')}${section}` : localizePath(locale, path)
}

/** The other language's address for this page: the same page where it exists in Bahasa, else that language's home. */
export function otherLocaleHref(locale: string, pathname: string): { href: string; target: 'en' | 'id'; samePage: boolean } {
  const target = locale === 'id' ? 'en' : 'id'
  const bare = stripLocalePrefix(pathname)
  const samePage = isIndonesianRoute(bare)
  return { href: localizePath(target, samePage ? bare : '/'), target, samePage }
}

/** The page key the header marks as current, as the prototype's body[data-page]. */
export function currentSection(pathname: string, hash = ''): 'app' | 'maitre-d' | 'partner' | null {
  const bare = stripLocalePrefix(pathname)
  if (bare === '/') return hash === '#c3b' ? 'maitre-d' : 'app'
  if (bare === '/maitre-d') return 'maitre-d'
  if (bare === '/partner') return 'partner'
  return null
}

import { stripLocalePrefix } from './availability'
import { localizePath } from './paths'

// These additions belong only to the review build. Existing public and
// protected deep links continue through the site's standard locale rules.
export function reviewPage(path: string) {
  const bare = stripLocalePrefix(path)
  return ['/how-it-works', '/get-makan', '/makan-pro'].includes(bare) || bare.startsWith('/how-it-works/')
}

export function previewPath(locale: string, href: string) {
  if (reviewPage(href.split(/[?#]/, 1)[0])) {
    return (locale === 'id' ? '/id' : '') + stripLocalePrefix(href)
  }
  return localizePath(locale, href)
}

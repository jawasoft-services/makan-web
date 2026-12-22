'use client'

import { useLocale, useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { track } from '@/lib/website-analytics'
import { previewPath, reviewPage } from '@/i18n/preview-paths'
import { otherLocaleHref } from './routes'
import { LANG_COOKIE, LANG_COOKIE_MAX_AGE } from '@/i18n/routing'

/**
 * "EN / ID", with the language of this page in bold: one tap opens the same page in the other language, with the same
 * query and hash, and remembers the choice (Devon approved the look and the fixed order, 22 Dec 2026). On a page with
 * no Bahasa version it opens that language's home; `samePageOnly` (the header) hides it there instead.
 */
export default function LocaleLink({ className, preview = false, samePageOnly = false }: { className?: string; preview?: boolean; samePageOnly?: boolean }) {
  const locale = useLocale()
  const pathname = usePathname()
  const t = useTranslations('Global')
  const { href: current, target, samePage } = otherLocaleHref(locale, pathname)
  const review = preview && reviewPage(pathname)
  const href = review ? previewPath(target, pathname) : current
  if (samePageOnly && !samePage && !review) return null
  return <a className={`locale-link ${className ?? ''}`.trim()} href={href} hrefLang={target} data-analytics-named=""
    aria-label={`EN / ID — ${t('language')}: ${target === 'id' ? t('indonesian') : t('english')}`}
    onClick={event => {
      if (samePage || review) event.currentTarget.href = `${href}${location.search}${location.hash}`
      document.cookie = `${LANG_COOKIE}=${target}; path=/; max-age=${LANG_COOKIE_MAX_AGE}; samesite=lax`   // the only place a language is remembered: an explicit pick
      track('language_changed', { from: locale, to: target })
    }}><span className={locale === 'en' ? 'on' : undefined}>EN</span><i>/</i><span className={locale === 'id' ? 'on' : undefined}>ID</span></a>
}

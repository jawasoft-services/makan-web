'use client'

import { useLocale, useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { track } from '@/lib/website-analytics'
import { previewPath, reviewPage } from '@/i18n/preview-paths'
import { otherLocaleHref } from './routes'
import { LANG_COOKIE, LANG_COOKIE_MAX_AGE } from '@/i18n/routing'

/**
 * "EN / ID": the same page in the other language where it exists in Bahasa (i18n/availability.ts),
 * otherwise that language's home. Remembers the choice the way LanguageSwitcher does.
 */
export default function LocaleLink({ className, preview = false }: { className?: string; preview?: boolean }) {
  const locale = useLocale()
  const pathname = usePathname()
  const t = useTranslations('Global')
  const { href: current, target } = otherLocaleHref(locale, pathname)
  const href = preview && reviewPage(pathname) ? previewPath(target, pathname) : current
  const text = locale === 'id' ? 'ID / EN' : 'EN / ID'
  return <a className={className} href={href} hrefLang={target} lang={target} data-analytics-named=""
    aria-label={`${text} — ${t('language')}: ${target === 'id' ? t('indonesian') : t('english')}`}
    onClick={event => {
      if (preview && (/^\/(?:id\/)?places(?:\/|$)/.test(pathname) || /^\/(?:id\/)?partner$/.test(pathname))) {
        const from = new URL(location.href)
        const destination = new URL(href, location.origin)
        const query = from.searchParams.get('q')
        if (query) destination.searchParams.set('q', query)
        if (from.searchParams.get('view') === 'map') destination.searchParams.set('view', 'map')
        if (from.hash === '#enquire') destination.hash = from.hash
        event.currentTarget.href = destination.href
      }
      document.cookie = `${LANG_COOKIE}=${target}; path=/; max-age=${LANG_COOKIE_MAX_AGE}; samesite=lax`   // the only place a language is remembered: an explicit pick
      track('language_changed', { from: locale, to: target })
    }}>{text}</a>
}

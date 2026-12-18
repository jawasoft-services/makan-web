import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import PartnerView from './PartnerView'
import { HOME_PREVIEW } from '@/lib/home-preview'

export const revalidate = 3600
export async function generateMetadata({ params }: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({locale, namespace:'Partner'})
  return createPageMetadata({title:t('metaTitle'), description:t('metaDescription'), path:locale === 'id' ? '/id/partner' : '/partner', locale, image:SITE_URL + (locale === 'id' ? '/id' : '') + '/partner/opengraph-image'})
}

/** Devon, 27 Nov 2026 ("EN London, ID Jakarta"): English features London, Bahasa features Jakarta. */
export default async function PartnerPage({ params }: {params: Promise<{locale: string}>}) {
  const {locale} = await params
  setRequestLocale(locale)
  if (HOME_PREVIEW) {
    const { default: OperatorJourney } = await import('@/components/partner/OperatorJourney')
    return <OperatorJourney locale={locale} />
  }
  return <PartnerView locale={locale} region={locale === 'id' ? 'jakarta' : 'london'} />
}

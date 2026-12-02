import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import PartnerView from '../PartnerView'

export const revalidate = 3600

/**
 * Devon, 2 Dec 2026: an English partner page for venue owners in Bali who read English better than Bahasa.
 * Same approved English copy as /partner; only the featured data changes to Bali. It is reached by link
 * (outreach, ads), never by a geo or IP choice. Its Bahasa counterpart is /id/partner. English only:
 * /id/partner/bali is not an Indonesian route, so proxy.ts sends it to this English address.
 */
export async function generateMetadata({ params }: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({locale, namespace:'Partner'})
  const base = createPageMetadata({title:t('metaTitle'), description:t('metaDescription'), path:'/partner/bali', image:SITE_URL + '/partner/opengraph-image'})
  return { ...base, alternates: { canonical: `${SITE_URL}/partner/bali`, languages: { en: `${SITE_URL}/partner/bali`, id: `${SITE_URL}/id/partner` } } }
}

export default async function BaliPartnerPage({ params }: {params: Promise<{locale: string}>}) {
  const {locale} = await params
  if (locale !== 'en') notFound()
  setRequestLocale(locale)
  return <PartnerView locale={locale} region="bali" />
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import PartnerView from '../PartnerView'

export const revalidate = 3600

/**
 * Devon, 2 Dec 2026: an English partner page for venue owners in Bali who read English better than Bahasa.
 * Same approved English copy as /partner; only the featured data changes to Bali. It is reached by link
 * (outreach, ads), never by a geo or IP choice. Its Bahasa counterpart is /id/partner. English only:
 * /id/partner/bali is not an Indonesian route, so proxy.ts sends it to this English address.
 */
/**
 * Devon, 9 Dec 2026 (site audit: /partner and /partner/bali shared one title and description): this page's
 * own search title and description, the approved /partner lines with "Bali" added. English only, like the page,
 * so they live here rather than in the two-language message files.
 */
const BALI_META_TITLE = 'Claim your Bali restaurant on Makan'
const BALI_META_DESCRIPTION = 'Claim your Bali restaurant on Makan for free. Guests who keep coming back earn their place as your regulars. No commission.'

export async function generateMetadata(): Promise<Metadata> {
  const base = createPageMetadata({title:BALI_META_TITLE, description:BALI_META_DESCRIPTION, path:'/partner/bali', image:SITE_URL + '/partner/opengraph-image'})
  return { ...base, alternates: { canonical: `${SITE_URL}/partner/bali`, languages: { en: `${SITE_URL}/partner/bali`, id: `${SITE_URL}/id/partner` } } }
}

export default async function BaliPartnerPage({ params }: {params: Promise<{locale: string}>}) {
  const {locale} = await params
  if (locale !== 'en') notFound()
  setRequestLocale(locale)
  return <PartnerView locale={locale} region="bali" />
}

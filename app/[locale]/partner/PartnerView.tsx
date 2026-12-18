import SimplePartner, { type PartnerRegion } from '@/components/partner/SimplePartner'

export type { PartnerRegion }

/**
 * /partner, /id/partner and /partner/bali. Devon, 16 Dec 2026: the page is rebuilt as a Makan Pro upsell in the home
 * page's system (components/partner/SimplePartner.tsx has the order, the sources of every word and the decisions). The
 * region picks the sample on the app screens (UK or Indonesia), the price (pounds in London, rupiah in Indonesia) and the
 * London-only closures line; page.tsx and bali/page.tsx keep each address's metadata.
 */
export default function PartnerView({ locale, region }: { locale: string; region: PartnerRegion }) {
  return <SimplePartner locale={locale} region={region} />
}

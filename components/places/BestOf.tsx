import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import StandingsTable from '@/components/standings/StandingsTable'
import { getStandingsPhotos } from '@/components/standings/standings-photos'
import type { StandingRow } from '@/lib/eat-standings'

/**
 * The best-of block on a city or area page (SEO wave 1, Devon 13 Dec 2026): the restaurants diners keep
 * picking there, in standings order, drawn with the standings board's own rows. Every word is existing copy.
 * Photos come from at most `rows.length` place documents, read when the page is rebuilt (hourly at most). With `href`
 * (a city's standings page) the heading is the link to the full ranking, so the sentence is not repeated as a link.
 */
export default async function BestOf({ rows, place, locale, href }: { rows: StandingRow[]; place: string; locale: string; href?: string }) {
  if (!rows.length) return null
  const [t, photos] = await Promise.all([getTranslations('Standings'), getStandingsPhotos(rows.map(row => row.placeId))])
  const heading = t('cityTitle', { city: place })
  return <>
    <h2 className="big md pl-best" data-rise="">{href ? <Link href={href}>{heading} <span aria-hidden="true">→</span></Link> : heading}</h2>
    <StandingsTable variant="leader" rows={rows} locale={locale} labels={{ eats: t('colEats'), yeets: t('colYeets') }} caption={heading} photos={photos.thumbs} />
  </>
}

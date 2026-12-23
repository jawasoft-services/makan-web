import { HOME_PREVIEW } from '@/lib/home-preview'
import type { Metadata } from 'next'
import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import Image from 'next/image'
import Link from 'next/link'
import AppTileLink from '@/components/places/AppTileLink'
import { placeCarryLink } from '@/lib/store-carry'
import SiteSchema from '@/components/SiteSchema'
import PlaceDishCard from '@/components/places/PlaceDishCard'
import { getMakanPick } from '@/lib/makan-pick-source'
import { dishPhotoMealId } from '@/lib/pick-photo'
import StoreButtons from '@/components/site/StoreButtons'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import { CITY_FLOOR, EVIDENCE_FLOOR, getEatStandings } from '@/lib/eat-standings'
import { getDirectoryPlace, getPlaceIndex } from '@/lib/place-directory'
import { getMaitredStateAt } from '@/lib/maitred'
import { localPhoto } from '@/lib/local-photo'
import { getPlacePhoto } from '@/lib/place-photo'
import { localizePath } from '@/i18n/paths'
import { mealPhotoUrl } from '@/lib/photo'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { countryCode } from '@/lib/country-code'
import { restaurantEvidence } from '@/lib/restaurant-search'
import { cityPages, citySlug } from '@/lib/city-pages'
import { venueName } from '@/lib/venue-name'

/** A public restaurant: what to order (one card), up to six of its meal photos (the app shows the rest), standings and
 * directions. Photos are addressed by meal id (lib/photo.ts): no Storage address is in this page.
 * The web publishes a separate, filtered projection; app-only progress is never included.
 * RM20773: drawn as the approved prototype's place page (strategy/website-direction-2026-11-25/site/
 * place-kendal-street-kitchen.html), from this place's own data; a part shows only when its data exists.
 */
// Cached for 60 s, then rebuilt in the background, never older than next.config.ts `expireTime`
// (300 s) (Devon, 11 Dec 2026). Each render reads Maître d' through the strict-expiry data cache.
export const revalidate = 60
export const dynamicParams = true

interface Props {
  params: Promise<{ locale: string; slug: string }>
}

// Prerender the meal-based set. Other eligible pages render on demand.
export async function generateStaticParams() {
  const all = await getPlaceIndex()
  return all.filter((p) => p.indexable).map((p) => ({ slug: p.slug }))
}

// Metadata and HTML must see the same publication state, including a withdrawal.
const load = cache(async (slug: string) => {
  const found = await getDirectoryPlace(slug)
  if (!found) return null
  const place = { ...found, name: venueName(found.name) }
  const [standings, maitred] = await Promise.all([getEatStandings(), getMaitredStateAt(place.placeId)])
  const row = standings.all.find((r) => r.placeId === place.placeId) ?? null
  const evidence = restaurantEvidence(place, Boolean(row && row.matchups > 0), maitred.status === 'held' ? maitred.venue : undefined)
  return { place, row, standings, maitred, ...evidence }
})

async function searchCopy(locale: string, found: NonNullable<Awaited<ReturnType<typeof load>>>) {
  const { place, row, pick, review } = found
  // The total includes posts outside this page. Only promise photos the page actually shows.
  const count = place.meals.length
  const t = await getTranslations({ locale, namespace: 'Places' })
  const name = place.name
  const located = place.where ? `${name}, ${place.where.city}, ${place.where.country}` : name
  // Keep the original tab title and share card. Only search metadata contains the order.
  const total = place.publicMealCount ?? count
  const title = place.where
    ? t(total ? 'metaTitleFoodLocated' : 'metaTitleLocated', { name, city: place.where.city })
    : t(total ? 'metaTitleFood' : 'metaTitle', { name })
  const date = review ? new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(review.visitDate)) : ''
  const shareDescription = review
    ? t('metaDescriptionReview', { place: located, count: total, date })
    : row && row.rank !== null
      ? t('metaDescriptionRanked', { place: located, count: total, eats: row.eats, rank: row.rank })
      : total ? t('metaDescriptionFood', { place: located, count: total }) : t('metaDescriptionEmpty', { place: located })
  const description = pick ? t('regularPick', { place: located, dish: pick })
    : review ? t('reviewPick', { place: located, date, author: review.author.name, summary: review.orderSummary })
    : row && row.rank !== null ? t('metaDescriptionRanked', { place: located, count, eats: row.eats, rank: row.rank })
    : count ? t(count === 1 ? 'metaDescriptionMeals' : 'metaDescriptionFood', { place: located, count }) : t('metaDescriptionEmpty', { place: located })
  return { title, description, shareDescription }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params
  const found = await load(slug)
  if (!found) return {}
  const { place, indexable } = found
  const path = `${locale === 'id' ? '/id' : ''}/places/${place.slug}`
  const { title, description, shareDescription } = await searchCopy(locale, found)
  const meta = createPageMetadata({
    title, description: shareDescription,
    path,
    locale,
    image: `${SITE_URL}${path}/opengraph-image`,
  })
  return { ...meta, description, ...(!indexable ? { robots: { index: false, follow: true } } : {}) }
}

export default async function PlacePage({ params }: Props) {
  const { locale, slug } = await params
  setRequestLocale(locale)
  const found = await load(slug)
  if (!found) notFound()
  const { place, row, standings, maitred, review, hasAnswer } = found
  const publicMealCount = place.publicMealCount ?? place.meals.length
  // A renamed place keeps its hash; send old links to the current slug.
  if (place.slug !== slug) permanentRedirect(localizePath(locale, `/places/${place.slug}`))
  const [t, nav, partner, link] = await Promise.all([getTranslations('Places'), getTranslations('Nav'), getTranslations('Partner'), getTranslations('PlaceLink')])
  const dayMonthYear = new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const percent = new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { style: 'percent', maximumFractionDigits: 0 })
  const prefix = locale === 'id' ? '/id' : ''
  const pageUrl = `${SITE_URL}${prefix}/places/${place.slug}`
  const restaurantId = `${SITE_URL}/places/${place.slug}#restaurant`
  const city = place.where ? standings.cities.find((c) => c.city === place.where?.city) : undefined
  // The crumb's city opens the city's restaurant page when it has one, else its standings (lib/city-pages.ts).
  const citySlugged = place.where ? citySlug(place.where.city) : null
  const matchupIds = new Set(standings.all.filter((r) => r.matchups > 0).map((r) => r.placeId))
  const cityPage = citySlugged ? cityPages(await getPlaceIndex(), matchupIds).find((c) => c.slug === citySlugged) ?? null : null
  const cityCrumb = cityPage ? { name: cityPage.city, path: `/places/city/${cityPage.slug}` } : city ? { name: city.city, path: `/standings/${city.slug}` } : null
  const ranked = Boolean(row && row.rank !== null)
  const hasGeo = place.lat !== null && place.lng !== null
  // One template (Devon, 19 Dec 2026, "Do both (Rec.)"): every venue gets Directions. Google Maps finds the venue from its
  // place id, so a place without stored coordinates (ULI Marylebone) no longer loses the button.
  const directionsUrl: string | null = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.name)}&destination_place_id=${encodeURIComponent(place.placeId)}`
  // Funnel dissection (Devon, 18 Dec 2026, "Build 1, 2 and 4"): a phone that installs from this page opens the app on this venue.
  const carry = placeCarryLink(place.placeId)
  const [googlePhoto, copy] = await Promise.all([getPlacePhoto(place.placeId), searchCopy(locale, found)])

  const orderTitle = t('whatToOrder', { name: place.name })
  const orderUrl = `${pageUrl}#what-to-order`
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': restaurantId,
    name: place.name,
    url: pageUrl,
    ...(place.address ? { address: { '@type': 'PostalAddress', streetAddress: place.address, ...(place.where ? { addressLocality: place.where.city, addressCountry: countryCode(place.where.country) } : {}) } } : {}),
    ...(hasGeo ? { geo: { '@type': 'GeoCoordinates', latitude: place.lat, longitude: place.lng } } : {}),
    ...(place.cuisine.length ? { servesCuisine: place.cuisine } : {}),
    ...(googlePhoto || place.meals.length ? { image: [...(googlePhoto ? [googlePhoto.uri] : []), ...place.meals.map((m) => `${SITE_URL}${mealPhotoUrl(m.id, 720)}`)] } : {}),
    ...(directionsUrl ? { hasMap: directionsUrl } : {}),
    description: copy.description,
    subjectOf: {
      '@type': 'WebPage',
      '@id': pageUrl, url: pageUrl,
      name: copy.title,
      isPartOf: { '@id': `${SITE_URL}/#website` },
      publisher: { '@id': `${SITE_URL}/#organization` },
      // A standings refresh says nothing about when someone last changed their order.
      ...(hasAnswer ? { hasPart: {
        '@type': 'WebPageElement', '@id': orderUrl, url: orderUrl, name: orderTitle,
        about: { '@id': restaurantId },
        text: copy.description,
      } } : {}),
      // The page cites the separate first-hand visit. It may disagree with the regular.
      ...(review ? { citation: {
        '@type': 'BlogPosting', '@id': `${SITE_URL}/blog/${review.slug}#article`, url: `${SITE_URL}/blog/${review.slug}`,
        author: { '@type': 'Person', name: review.author.name }, inLanguage: 'en',
        datePublished: review.datePublished, dateModified: review.dateModified, abstract: review.orderSummary,
      } } : {}),
      inLanguage: locale === 'id' ? 'id' : 'en',
      mainEntity: { '@id': restaurantId },
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t('standings'), item: `${SITE_URL}${prefix}/standings` },
          ...(cityCrumb ? [{ '@type': 'ListItem', position: 2, name: cityCrumb.name, item: `${SITE_URL}${prefix}${cityCrumb.path}` }] : []),
          { '@type': 'ListItem', position: cityCrumb ? 3 : 2, name: place.name, item: pageUrl },
        ],
      },
    },
  }

  if (HOME_PREVIEW) {
    const { default: Restaurant } = await import('@/components/places/Restaurant')
    return <Restaurant locale={locale} place={place} state={maitred} directionsUrl={directionsUrl}
      cityCrumb={cityCrumb} schema={schema} />
  }

  // Meta row: cuisine · meals, leaving out what this place lacks.
  const meta = [
    place.cuisine.join(', '),
    publicMealCount ? t('mealsShort', { count: publicMealCount }) : '',
  ].filter(Boolean)
  // Google names often carry the branch after a pipe or dash; the readers turn a pipe into a comma (lib/venue-name.ts),
  // so "The Hart, Marylebone" arrives here. A short branch (three words at most) gets its own smaller line, and so does
  // an address-style one with a number in it, however long ("Sushi Bar" / "Shop 3, Level 2, Grand Indonesia Mall";
  // Devon, 1 Dec 2026). Any other longer tail is part of the name ("Bread, Butter and Wine Bar").
  const branch = (m: RegExpMatchArray | null) => m && (/\d/.test(m[2]) || (m[2].split(/\s+/).length <= 3 && !/&|\band\b/i.test(m[2]))) ? m : null
  const parts = branch(place.name.trim().match(/^(.+?)\s+[-–—]\s+(.+)$/)) ?? branch(place.name.trim().match(/^(.+?),\s+(.+)$/))
  const mainName = parts ? parts[1] : place.name.trim()
  const name = parts ? <>{mainName}<span className="sr"> · </span><span className="pk-area">{parts[2]}</span></> : mainName
  // One answer card on the first screen (Devon, 22 Dec 2026, "Build A plus list"; components/places/PlaceDishCard): the
  // Maître d’'s published usual, else the Makan pick. It carries a photo only when a public meal on this page is of that
  // dish (lib/pick-photo.ts). Google's venue photo and the newest meal never stand in for it.
  const makanPick = await getMakanPick(place.placeId, maitred.status)
  const dish = (maitred.status === 'held' ? maitred.venue.notes.always : '') || makanPick?.name || ''
  const dishMealId = dish ? await dishPhotoMealId(place, dish) : null
  const dishMeal = place.meals.find((m) => m.id === dishMealId)
  const reviewPhotos = review ? review.meals.filter(m => m.photo) : []
  const orderPhotos = reviewPhotos.length >= 3 ? reviewPhotos.slice(1, 3) : reviewPhotos.slice(0, 2)
  const standing = Boolean(row && (ranked || row.cityRank !== null || row.matchups > 0))
  const cityRanked = Boolean(row && row.cityRank !== null && city)
  const em = (chunks: React.ReactNode) => <em>{chunks}</em>
  // The card shows the dish's own meal; the list shows the rest, so no photo appears twice on the page.
  const listMeals = place.meals.filter((m) => m !== dishMeal)
  const mealLabel = (m: { caption: string; mealType: string }) => m.caption || m.mealType || t('mealFallback')
  // Website photo protection (Devon, 2 Dec 2026, option A): the page shows six photos; the list's last row says how many
  // more public meals there are and opens the app. The number is the place's public count less the meals shown here.
  const moreMeals = listMeals.length ? Math.max(0, publicMealCount - place.meals.length) : 0
  const moreLabel = `+${new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB').format(moreMeals)}`
  const allMeals = partner('findMeals', { count: publicMealCount })
  const d = (s: string) => ({ '--d': s }) as React.CSSProperties
  // Table scans (Devon, 17 Dec 2026, version C of the diner-QR test): a diner who scanned the venue's table card
  // (`?src=table`, functions/ownerPage/view.js tableCardLink) gets the dish first, then the ask to post, on the first
  // screen. The page stays one cached page for every visitor: the inline script below marks <main> before the hero is
  // parsed, and CSS (site.css, "Table scans") swaps the hero buttons for the ask and hides the chapters a seated diner
  // does not need. Without JavaScript, or from anywhere else, the page is unchanged.
  // Crown shares (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"): a stranger who opens a Maître d’'s shared link
  // (`?src=crown`) must see the pick the post promised on the first screen. The card is now there for every visitor, so
  // that link needs no copy of its own.
  const scanSeat = maitred.status === 'held' || maitred.status === 'vacant'
  const scanAsk = <>
    <h2 className="big md">{maitred.status === 'held' ? t('scanHeldHead') : maitred.status === 'vacant' ? t('scanOpenHead') : t('dinerTitle')}</h2>
    <p className="lede">{scanSeat ? t('scanBody') : t('dinerBody', { name: mainName })}</p>
    <div className="btns"><StoreButtons location="restaurant-qr" carry={carry}>+ {t('postMeal')}</StoreButtons></div>
  </>
  // Photos first (Devon, 22 Dec 2026): the table card promises photos, so a scan shows two of the diners' meals under the
  // card, the dish's own first: the card's photo when there is one, else a meal whose caption names the dish. The two leave
  // the list, so no photo appears twice. With a dish named, the app comes next and the ask to post follows the list; with
  // none, that ask takes the first screen.
  const scanFirst = dishMeal ?? (dish ? listMeals.find((m) => m.caption.toLowerCase().includes(dish.toLowerCase())) : undefined)
  const scanMeals = [...(scanFirst ? [scanFirst] : []), ...listMeals.filter((m) => m !== scanFirst)].slice(0, 2)
  const scanListEmpty = !moreMeals && listMeals.every((m) => scanMeals.includes(m))

  return (
    // suppressHydrationWarning: the table-scan script adds data-scan to this element before React hydrates it.
    <main id="main-content" className="sx pk" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: "(function(){try{var s=new URLSearchParams(location.search).get('src');if(s==='table')document.currentScript.parentElement.setAttribute('data-scan',s)}catch(e){}})()" }} />
      <SiteSchema locale={locale} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />

      <section className="ch white pk-hero" aria-label={place.name}>
        <div className={listMeals.length ? 'wrap pk-top' : 'wrap'}>
          <div className="pk-lead">
            <p className="pk-crumb" data-rise="">
              <Link href={localizePath(locale, '/standings')}>{t('standings')}</Link>
              {cityCrumb ? <> · <Link href={localizePath(locale, cityCrumb.path)}>{cityCrumb.name}</Link></> : place.where ? <> · {place.where.city}</> : null}
            </p>
            <h1 data-rise="" style={d('.04s')}>{name}</h1>
            {meta.length ? <p className="pk-meta" data-rise="" style={d('.08s')}>{meta.join(' · ')}</p> : null}
            <PlaceDishCard locale={locale} state={maitred} pick={makanPick} hasMeals={publicMealCount > 0}
              photo={dishMeal ? { src: mealPhotoUrl(dishMeal.id, 720), alt: `${dish}, ${place.name}`, href: `/meal/${dishMeal.id}`, username: dishMeal.username } : null}
              review={review ? { author: review.author.name, summary: review.orderSummary } : undefined} />
            <div className="btns pk-visit" data-rise="" style={d('.22s')}>
              {/* Devon, 19 Dec 2026, "Do both (Rec.)" (board output/crown-x-share-boards-20261219/boards/cta_uli.png): most visitors
                  arrive from a share, not at the table, so the hero opens the venue in Makan. A seated diner still gets "+ Post a
                  meal here" in the table-scan ask below (which replaces these buttons) and in "Eaten here?". */}
              <StoreButtons location="place-hero" badges={false} carry={carry}>{link('open')}</StoreButtons>
              {directionsUrl ? <a className="btn line" href={directionsUrl} target="_blank" rel="noopener">{t('directions')}</a> : null}
            </div>
            <div className="pk-scan">
              {scanMeals.length ? <div className={scanMeals.length > 1 ? 'pk-scan-ph' : 'pk-scan-ph one'}>{scanMeals.map((m) => <Link key={m.id} href={`/meal/${m.id}`} prefetch={false}>
                <Image src={mealPhotoUrl(m.id, 480)} alt={m.caption ? `${m.caption}, ${place.name}` : t('mealAlt', { name: place.name })} width={480} height={480} sizes="(max-width: 820px) 46vw, 260px" loading="lazy" />
              </Link>)}</div> : null}
              {dish ? <>
                <h2 className="big md pk-keep">{t('scanKeepHead')}</h2>
                <div className="btns"><StoreButtons location="restaurant-qr" carry={carry}>{t('scanGet')}</StoreButtons></div>
              </> : scanAsk}
            </div>
            {place.address ? <p className="pk-addr" data-rise="" style={d('.26s')}>{place.address}</p> : null}
            {/* The owner's way in, one quiet line under the address; the full ask stays in pk-duo. */}
            <p className="pk-own" data-rise="" style={d('.3s')}>{t('ownerTitle')} {place.claimed
              ? <Link href={localizePath(locale, '/partner')}>{t('ownerCta')}</Link>
              : <Link href={localizePath(locale, `/claim/${place.slug}`)}>{t('claimCta')}</Link>}</p>
          </div>
          {listMeals.length ? <section className="pk-meals" id="meals" data-scan-empty={scanListEmpty ? '' : undefined} aria-labelledby="meals-at">
            <h2 id="meals-at">{t('mealsAt', { name: mainName })}</h2>
            <ul className="pk-list">
              {listMeals.map((m) => <li key={m.id} className={scanMeals.includes(m) ? 'pk-scan-shown' : undefined}><Link href={`/meal/${m.id}`} prefetch={false}>
                <Image src={mealPhotoUrl(m.id, 192)} alt={m.caption ? `${m.caption}, ${place.name}` : t('mealAlt', { name: place.name })} width={56} height={56} loading="lazy" />
                <span><b>{mealLabel(m)}</b><small>{m.username ? `@${m.username} · ` : ''}<time dateTime={m.at}>{dayMonthYear.format(new Date(m.at))}</time></small></span>
              </Link></li>)}
              {moreMeals > 0 ? <li className="pk-more"><AppTileLink appPage={localizePath(locale, '/app')} surface="place-tile" carry={carry} label={`${nav('getApp')}, ${allMeals}`}>
                <span className={moreLabel.length > 4 ? 'pk-more-n long' : 'pk-more-n'} aria-hidden="true">{moreLabel}</span>
                <span><b>{nav('getApp')}</b><small>{allMeals}</small></span>
              </AppTileLink></li> : null}
            </ul>
          </section> : null}
        </div>
      </section>

      {dish ? <section className="ch white pk-scan-ask"><div className="wrap">{scanAsk}</div></section> : null}

      {review ? <section className="ch white pk-review" aria-labelledby="visit">
        <div className="wrap">
          <h2 id="visit">{t('firsthandVisit', { author: review.author.name })} · <time dateTime={review.visitDate}>{dayMonthYear.format(new Date(review.visitDate))}</time></h2>
          {/* With no dish to name, the card above already gives this order. */}
          {dish ? <p lang="en" className="pk-say" data-rise="">{review.orderSummary}</p> : null}
          <p className="pk-bill" data-rise="">{t('visitBill', { total: review.bill.total, covers: review.bill.covers })}</p>
          <div className="btns" data-rise=""><Link className="btn line" href={`/blog/${review.slug}`} prefetch={false}>{t('fullReview')}</Link></div>
          {orderPhotos.length ? <div className="grid2">{orderPhotos.map((m, i) => <Image key={m.photo} className="ph" data-pop="" style={d(`${i * 0.12}s`)} src={localPhoto(m.photo as string, 300)} alt={m.alt} width={1280} height={1280} loading="lazy" />)}</div> : null}
        </div>
      </section> : null}

      <section className="ch white pk-stand" aria-labelledby={standing ? 'standing' : 'how-eat'}>
        <div className={standing ? 'wrap split' : 'wrap'}>
          {standing && row ? <div>
            <p className="cap" data-rise="">{t('standingBand')}</p>
            {ranked || cityRanked ? <h2 className="big md" id="standing" data-rise="" style={d('.06s')}>{cityRanked && city ? t.rich('rankCityRich', { rank: row.cityRank ?? 0, city: city.city, em }) : t('rankGlobal', { rank: row.rank ?? 0 })}</h2> : null}
            {cityRanked && ranked ? <p className="lede pk-rank" data-rise="" style={d('.12s')}>{t('rankGlobal', { rank: row.rank ?? 0 })}</p>
              : !ranked ? <p className="lede pk-rank" id={cityRanked ? undefined : 'standing'} data-rise="" style={d('.12s')}>{t('underFloor', { matchups: row.matchups, floor: EVIDENCE_FLOOR, cityFloor: CITY_FLOOR })}</p> : null}
            {ranked ? <dl className="nums">
              <div><dt className="num or" data-count={Math.round(row.eatRate * 100)} data-suffix="%">{percent.format(row.eatRate)}</dt><dd><small>{t('eatRate')}</small></dd></div>
              <div><dt className="num" data-count={row.eats}>{row.eats}</dt><dd><small>{t('eats')}</small></dd></div>
              <div><dt className="num" data-count={row.yeets}>{row.yeets}</dt><dd><small>{t('yeets')}</small></dd></div>
              <div><dt className="num" data-count={row.matchups}>{row.matchups}</dt><dd><small>{t('matchups')}</small></dd></div>
            </dl> : row.matchups > 0 ? <dl className="nums"><div><dt className="num">{row.matchups}/{EVIDENCE_FLOOR}</dt><dd><small>{t('matchupsToward')}</small></dd></div></dl> : null}
          </div> : null}
          <div>
            {standing ? <h3 className="pk-howt" data-rise="">{t('howTitle')}</h3> : <h2 className="pk-howt" id="how-eat" data-rise="">{t('howTitle')}</h2>}
            <ul className="pk-steps">{(['how1', 'how2', 'how3'] as const).map((k, i) => <li key={k} data-rise="" style={d(`${i * 0.08}s`)}>{t(k, { floor: EVIDENCE_FLOOR })}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="ch peach pk-duo">
        <div className="wrap pk-two">
          <div>
            <h2 className="big md" data-rise="">{t('dinerTitle')}</h2>
            <p className="lede" data-rise="" style={d('.08s')}>{t('dinerBody', { name: mainName })}</p>
            <div className="btns" data-rise="" style={d('.14s')}><StoreButtons location="place" carry={carry}>+ {t('postMeal')}</StoreButtons></div>
          </div>
          <div>
            <h2 className="big md" data-rise="">{t('ownerTitle')}</h2>
            <ul className="pk-gains">{(['ownerGain1', 'ownerGain2', 'ownerGain3'] as const).map((k, i) => <li key={k} data-rise="" style={d(`${0.08 + i * 0.06}s`)}>{t(k)}</li>)}</ul>
            <div className="btns" data-rise="" style={d('.26s')}>
              {place.claimed ? null : <Link className="btn ink" href={localizePath(locale, `/claim/${place.slug}`)}>{t('claimCta')}</Link>}
              <Link className={place.claimed ? 'btn ink' : 'btn line'} href={localizePath(locale, '/partner')}>{t('ownerCta')}</Link>
            </div>
            <p className="small pk-founder" data-rise="">{t('ownerFounder')}</p>
          </div>
        </div>
      </section>
    </main>
  )
}

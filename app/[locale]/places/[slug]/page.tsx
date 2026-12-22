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
import PlaceSeat from '@/components/places/PlaceSeat'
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
import { getPrintVenue } from '@/lib/print-venues'

/** A public restaurant: six of its meal photos (the hero and five more; the app shows the rest), Maître d’ notes,
 * standings and directions. Photos are addressed by meal id (lib/photo.ts): no Storage address is in this page.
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
  const monthYear = new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric' })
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
  // Lead with a real public meal tagged to this venue; keep the source photo as fallback.
  // Funnel dissection (Devon, 18 Dec 2026, "Build 1, 2 and 4"): a phone that installs from this page opens the app on this venue.
  const carry = placeCarryLink(place.placeId)
  const [googlePhoto, copy] = await Promise.all([getPlacePhoto(place.placeId), searchCopy(locale, found)])
  const heroMeal = place.meals[0]
  const hero = heroMeal ? { src: mealPhotoUrl(heroMeal.id, 720), alt: heroMeal.caption ? `${heroMeal.caption}, ${place.name}` : t('mealAlt', { name: place.name }) } : googlePhoto ? { src: googlePhoto.uri, alt: place.name } : null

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

  // Meta row: cuisine · meals · since, leaving out what this place lacks.
  const meta = [
    place.cuisine.join(', '),
    publicMealCount ? t('mealsShort', { count: publicMealCount }) : '',
    place.since ? t('since', { date: monthYear.format(new Date(place.since)) }) : '',
  ].filter(Boolean)
  // Google names often carry the branch after a pipe or dash; the readers turn a pipe into a comma (lib/venue-name.ts),
  // so "The Hart, Marylebone" arrives here. A short branch (three words at most) gets its own smaller line, and so does
  // an address-style one with a number in it, however long ("Sushi Bar" / "Shop 3, Level 2, Grand Indonesia Mall";
  // Devon, 1 Dec 2026). Any other longer tail is part of the name ("Bread, Butter and Wine Bar"). A one-part name
  // keeps its last word in orange.
  const branch = (m: RegExpMatchArray | null) => m && (/\d/.test(m[2]) || (m[2].split(/\s+/).length <= 3 && !/&|\band\b/i.test(m[2]))) ? m : null
  const parts = branch(place.name.trim().match(/^(.+?)\s+[-–—]\s+(.+)$/)) ?? branch(place.name.trim().match(/^(.+?),\s+(.+)$/))
  const mainName = parts ? parts[1] : place.name.trim()
  const words = mainName.split(/\s+/)
  const name = parts
    ? <>{mainName}<span className="sr"> · </span><span className="pk-area">{parts[2]}</span></>
    : words.length > 1 ? <>{words.slice(0, -1).join(' ')} <em>{words.at(-1)}</em></> : mainName
  const nameSize = mainName.length > 18 ? 'big' : 'big xl'
  // The Maître d’ (components/places/PlaceSeat): a published usual sits in "What to order"; every other proven state is the
  // honest empty state in the same slot, so a venue with a review and one without read as one template.
  const usual = maitred.status === 'held' && Boolean(maitred.venue.notes.always)
  const reviewPhotos = review ? review.meals.filter(m => m.photo) : []
  const orderPhotos = reviewPhotos.length >= 3 ? reviewPhotos.slice(1, 3) : reviewPhotos.slice(0, 2)
  const standing = Boolean(row && (ranked || row.cityRank !== null || row.matchups > 0))
  const cityRanked = Boolean(row && row.cityRank !== null && city)
  const em = (chunks: React.ReactNode) => <em>{chunks}</em>
  // The hero shows the newest meal; the grid shows the rest, so no photo appears twice on the page.
  const gridMeals = heroMeal ? place.meals.slice(1) : place.meals
  const mealLabel = (m: { caption: string; mealType: string }) => m.caption || m.mealType || t('mealFallback')
  // Website photo protection (Devon, 2 Dec 2026, option A): the page shows six photos; the grid's last tile says how many
  // more public meals there are and opens the app. The number is the place's public count less the meals shown here.
  const moreMeals = gridMeals.length ? Math.max(0, publicMealCount - place.meals.length) : 0
  const moreLabel = `+${new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB').format(moreMeals)}`
  const allMeals = partner('findMeals', { count: publicMealCount })
  const d = (s: string) => ({ '--d': s }) as React.CSSProperties
  // Table scans (Devon, 17 Dec 2026, version C of the diner-QR test): a diner who scanned the venue's table card
  // (`?src=table`, functions/ownerPage/view.js tableCardLink) gets the Maître d’'s dish first, then the ask to post, on
  // the first screen. The page stays one cached page for every visitor: the inline script below marks <main> before the
  // hero is parsed, and CSS (site.css, "Table scans") swaps the hero buttons for the ask and hides the chapters a seated
  // diner does not need. Without JavaScript, or from anywhere else, the page is unchanged.
  // Photos first (Devon, 22 Dec 2026): the table card promises photos, so a scan's first screen shows two of the diners' meals
  // under the dish, the Maître d’'s dish first when a caption names it. The ask to post follows the grid. A diner's dish
  // without public meals keeps the ask in the hero. The hero photo hides on a scan, so its meal joins the grid there when it is not
  // one of the two, and the two leave the grid: no photo appears twice on either page.
  // One of three answers (D-036, 22 Dec 2026): a diner's published dish; else the restaurant's own first dish, labelled as
  // the restaurant's and without the crown; else none. Without a diner's dish the ask is for a verdict and the title.
  const houseDish = usual ? '' : getPrintVenue(place.placeId)?.dish?.trim() ?? ''
  const leadDish = (maitred.status === 'held' && maitred.venue.notes.always.trim() || houseDish).toLowerCase()
  const dishMeal = leadDish ? place.meals.find((m) => m.caption.toLowerCase().includes(leadDish)) : undefined
  const others = place.meals.filter((m) => m !== dishMeal)
  // With no diner's dish the photos carry the answer, so meals with a caption go first and show it.
  const scanMeals = [...(dishMeal ? [dishMeal] : []), ...(usual ? others : [...others.filter((m) => m.caption), ...others.filter((m) => !m.caption)])].slice(0, 2)
  const scanIds = new Set(scanMeals.map((m) => m.id))
  const scanGrid = [...(heroMeal && !scanIds.has(heroMeal.id) ? [heroMeal] : []), ...gridMeals]
  const scanGridEmpty = place.meals.length <= scanMeals.length && !moreMeals
  const titleOpen = maitred.status !== 'disabled'
  const postAsk = <>
    <h2 className="big md">{usual ? t('scanHeldHead') : t('dinerTitle')}</h2>
    <p className="lede">{usual ? t('scanBody') : t('dinerBody', { name: mainName })}</p>
    <div className="btns"><StoreButtons location="restaurant-qr" carry={carry}>+ {t('postMeal')}</StoreButtons></div>
  </>
  const verdictAsk = <>
    <h2 className="big md">{t(houseDish ? 'scanVerdictHouse' : 'scanVerdictHead')}</h2>
    <p className="lede">{t('scanVerdictBody')}</p>
    <div className="btns"><StoreButtons location="restaurant-qr" carry={carry}>{t('scanVerdict')}</StoreButtons></div>
  </>
  // Crown shares (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"; board output/crown-x-share-boards-20261219/boards/x_round2.png,
  // L3): a stranger who opens a Maître d’'s shared link (`?src=crown`, munchies-rn utils/sharePolicy.ts) sees the pick the
  // post promised on the first screen, under "+ Post a meal here". The same script marks <main>, so the page stays one
  // cached page; CSS (site.css, "Crown shares") shows this copy of the card and hides the one in "What to order".

  return (
    // suppressHydrationWarning: the table-scan and crown-share script adds data-scan to this element before React hydrates it.
    <main id="main-content" className="sx pk" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: "(function(){try{var s=new URLSearchParams(location.search).get('src');if(s==='table'||s==='crown')document.currentScript.parentElement.setAttribute('data-scan',s)}catch(e){}})()" }} />
      <SiteSchema locale={locale} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />

      <section className="ch pk-hero" aria-label={place.name}>
        <div className="wrap split mid">
          <div>
            <p className="pk-crumb" data-rise="">
              <Link href={localizePath(locale, '/standings')}>{t('standings')}</Link>
              {cityCrumb ? <> · <Link href={localizePath(locale, cityCrumb.path)}>{cityCrumb.name}</Link></> : place.where ? <> · {place.where.city}</> : null}
            </p>
            <h1 className={nameSize} data-rise="" style={d('.08s')}>{name}</h1>
            {meta.length ? <p className="pk-meta" data-rise="" style={d('.14s')}>{meta.join(' · ')}</p> : null}
            {cityRanked && row && city ? <p className="pk-badge" data-rise="" style={d('.18s')}>{t('rankCity', { rank: row.cityRank ?? 0, city: city.city })}</p>
              : ranked && row ? <p className="pk-badge" data-rise="" style={d('.18s')}>{t('rankGlobal', { rank: row.rank ?? 0 })}</p> : null}
            <div className="btns pk-visit" data-rise="" style={d('.22s')}>
              {/* Devon, 19 Dec 2026, "Do both (Rec.)" (board output/crown-x-share-boards-20261219/boards/cta_uli.png): most visitors
                  arrive from a share, not at the table, so the hero opens the venue in Makan. A seated diner still gets "+ Post a
                  meal here" in the table-scan ask below (which replaces these buttons) and in "Eaten here?". */}
              <StoreButtons location="place-hero" badges={false} carry={carry}>{link('open')}</StoreButtons>
              {directionsUrl ? <a className="btn line" href={directionsUrl} target="_blank" rel="noopener">{t('directions')}</a> : null}
            </div>
            <div className="pk-scan">
              {usual ? <PlaceSeat locale={locale} placeName={place.name} state={maitred} variant="usual" /> : null}
              {houseDish ? <div className="pk-house">
                <span className="mdcap">{t('scanHouseLabel')}</span>
                <span className="mddish">{houseDish}</span>
              </div> : null}
              {scanMeals.length ? <div className={scanMeals.length > 1 ? 'pk-scan-ph' : 'pk-scan-ph one'}>{scanMeals.map((m) => <Link key={m.id} href={`/meal/${m.id}`} prefetch={false}>
                <Image className="ph" src={mealPhotoUrl(m.id, 480)} alt={m.caption ? `${m.caption}, ${place.name}` : t('mealAlt', { name: place.name })} width={480} height={480} sizes="(max-width: 820px) 46vw, 280px" loading="lazy" />
                {!usual && m.caption ? <b>{m.caption}</b> : null}
              </Link>)}</div> : null}
              {!usual ? titleOpen ? verdictAsk : postAsk : scanMeals.length ? <>
                <h2 className="big md">{t('scanKeepHead')}</h2>
                <div className="btns"><StoreButtons location="restaurant-qr" carry={carry}>{t('scanGet')}</StoreButtons></div>
              </> : postAsk}
            </div>
            {place.address ? <p className="pk-addr" data-rise="" style={d('.26s')}>{place.address}</p> : null}
            {/* The owner's way in, one quiet line under the address; the full ask stays in pk-duo. */}
            <p className="pk-own" data-rise="" style={d('.3s')}>{t('ownerTitle')} {place.claimed
              ? <Link href={localizePath(locale, '/partner')}>{t('ownerCta')}</Link>
              : <Link href={localizePath(locale, `/claim/${place.slug}`)}>{t('claimCta')}</Link>}</p>
            {usual ? <div className="pk-crown"><PlaceSeat locale={locale} placeName={place.name} state={maitred} variant="usual" /></div> : null}
          </div>
          {hero ? <figure className="meal pk-hero-ph" data-pop="" style={d('.2s')}>
            <Image className="ph" src={hero.src} alt={hero.alt} width={720} height={720} sizes="(max-width: 820px) 86vw, 440px" loading="eager" fetchPriority="high" />
            {heroMeal ? <figcaption><Link href={`/meal/${heroMeal.id}`} prefetch={false}>{mealLabel(heroMeal)}</Link>
              <small>{heroMeal.username ? `@${heroMeal.username} · ` : ''}<time dateTime={heroMeal.at}>{dayMonthYear.format(new Date(heroMeal.at))}</time></small></figcaption>
              : googlePhoto ? <figcaption><small>
                {googlePhoto.authorUri ? <a href={googlePhoto.authorUri} rel="noopener" target="_blank">{t('photoCredit', { author: googlePhoto.author || 'Google Maps' })}</a> : t('photoCredit', { author: googlePhoto.author || 'Google Maps' })}
              </small></figcaption> : null}
          </figure> : null}
        </div>
      </section>

      <section className="ch white pk-order" aria-labelledby="what-to-order" data-usual-only={usual && !review ? '' : undefined} data-order-empty={usual || review ? undefined : ''}>
        <div className="wrap split">
          <div className="sticky">
            <h2 className="big md" id="what-to-order" data-rise="">{t('whatToOrder', { name: mainName })}</h2>
            {review ? <p className="small" data-rise="" style={d('.1s')}>{t('firsthandVisit', { author: review.author.name })} · <time dateTime={review.visitDate}>{dayMonthYear.format(new Date(review.visitDate))}</time></p>
              : usual || maitred.status === 'held' ? null : <p className="small" data-rise="" style={d('.1s')}>{t('maitredNoNote')}</p>}
          </div>
          <div>
            {usual ? <PlaceSeat locale={locale} placeName={place.name} state={maitred} variant="usual" /> : null}
            {review ? <>
              <p lang="en" className="pk-say" data-rise="">{review.orderSummary}</p>
              <p className="pk-bill" data-rise="">{t('visitBill', { total: review.bill.total, covers: review.bill.covers })}</p>
              <div className="btns" data-rise=""><Link className="btn line" href={`/blog/${review.slug}`} prefetch={false}>{t('fullReview')}</Link></div>
              {orderPhotos.length ? <div className="grid2">{orderPhotos.map((m, i) => <Image key={m.photo} className="ph" data-pop="" style={d(`${i * 0.12}s`)} src={localPhoto(m.photo as string, 300)} alt={m.alt} width={1280} height={1280} loading="lazy" />)}</div> : null}
            </> : null}
            {/* Every other proven Maître d’ state (open seat, no usual yet, undecided, paused); nothing beside a usual. */}
            <PlaceSeat locale={locale} placeName={place.name} state={maitred} variant="seat" />
          </div>
        </div>
      </section>

      {gridMeals.length ? <section className="ch pk-meals" id="meals" data-scan-empty={scanGridEmpty ? '' : undefined} aria-labelledby="meals-at">
        <div className="wrap">
          <h2 className="big md" id="meals-at" data-rise="">{t('mealsAt', { name: mainName })}</h2>
          <ul className="pk-grid">
            {scanGrid.map((m, i) => <li key={m.id} className={m === heroMeal ? 'pk-scan-only' : scanIds.has(m.id) ? 'pk-scan-shown' : undefined} data-rise="" style={d(`${Math.min(i, 5) * 0.05}s`)}><Link href={`/meal/${m.id}`} prefetch={false}>
              <Image className="ph" src={mealPhotoUrl(m.id, 480)} alt={m.caption ? `${m.caption}, ${place.name}` : t('mealAlt', { name: place.name })} width={480} height={480} sizes="(max-width: 820px) 46vw, 380px" loading="lazy" />
              <b>{mealLabel(m)}</b>
              <span>{m.username ? `@${m.username} · ` : ''}<time dateTime={m.at}>{dayMonthYear.format(new Date(m.at))}</time></span>
            </Link></li>)}
            {moreMeals > 0 ? <li className="pk-more" data-scan-row={(place.meals.length - scanMeals.length) % 2 ? undefined : ''} data-rise="" style={d(`${Math.min(gridMeals.length, 5) * 0.05}s`)}><AppTileLink appPage={localizePath(locale, '/app')} surface="place-tile" carry={carry} label={`${nav('getApp')}, ${allMeals}`}>
              <span className={moreLabel.length > 4 ? 'pk-more-n long' : 'pk-more-n'} aria-hidden="true">{moreLabel}</span>
              <b>{nav('getApp')}</b>
              <span>{allMeals}</span>
            </AppTileLink></li> : null}
          </ul>
        </div>
      </section> : null}

      {usual && scanMeals.length ? <section className="ch pk-scan-ask"><div className="wrap">{postAsk}</div></section> : null}

      <section className="ch white pk-stand" aria-labelledby={standing ? 'standing' : 'how-eat'}>
        <div className="wrap split">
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
          </div> : <h2 className="big md" id="how-eat" data-rise="">{t('howTitle')}</h2>}
          <div>
            {standing ? <h3 className="pk-howt" data-rise="">{t('howTitle')}</h3> : null}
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

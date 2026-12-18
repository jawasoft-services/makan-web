import Image from 'next/image'
import Link from 'next/link'
import AppTileLink from '@/components/places/AppTileLink'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { mealPhotoUrl } from '@/lib/photo'
import type { DirectoryMeal } from '@/lib/place-directory'

interface Props {
  locale: string
  placeName: string
  /** The meals to draw, already cut to what the page may show (six photos at most per page, lib/place-directory.ts). */
  meals: DirectoryMeal[]
  publicMealCount: number
  /** The claim link (or the venue's place link) the "+N" tile carries through a phone's install. */
  carry?: string
}

/**
 * A claim page's meal photos (/claim/<token>): the restaurant page's grid (app/[locale]/places/[slug]/page.tsx, same
 * markup and classes), so an owner sees the meals diners saved there (Devon, 10 Dec 2026). Change both together.
 * Website photo protection (Devon, 2 Dec 2026, option A): a page shows six photos; the grid's last tile says how many
 * more public meals there are and opens the app. The number is the place's public count less the meals on the page.
 */
export default async function PlaceMealGrid({ locale, placeName, meals: pageMeals, publicMealCount, carry }: Props) {
  if (!pageMeals.length) return null
  // Six tiles at most, like the restaurant page's grid (hero + five + tile): when the "+N" tile shows, it takes the
  // sixth photo's place, so the grid fills two rows of three (or three of two) with no tile left alone (Devon, 11 Dec 2026).
  const meals = publicMealCount > pageMeals.length ? pageMeals.slice(0, 5) : pageMeals
  const [t, nav, partner] = await Promise.all([getTranslations('Places'), getTranslations('Nav'), getTranslations('Partner')])
  const dayMonthYear = new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const mealLabel = (m: DirectoryMeal) => m.caption || m.mealType || t('mealFallback')
  const moreMeals = Math.max(0, publicMealCount - meals.length)
  const moreLabel = `+${new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB').format(moreMeals)}`
  const allMeals = partner('findMeals', { count: publicMealCount })
  const d = (s: string) => ({ '--d': s }) as React.CSSProperties

  return (
    <ul className="pk-grid">
      {meals.map((m, i) => <li key={m.id} data-rise="" style={d(`${Math.min(i, 5) * 0.05}s`)}><Link href={`/meal/${m.id}`} prefetch={false}>
        <Image className="ph" src={mealPhotoUrl(m.id, 480)} alt={m.caption ? `${m.caption}, ${placeName}` : t('mealAlt', { name: placeName })} width={480} height={480} sizes="(max-width: 820px) 46vw, 380px" loading="lazy" />
        <b>{mealLabel(m)}</b>
        <span>{m.username ? `@${m.username} · ` : ''}<time dateTime={m.at}>{dayMonthYear.format(new Date(m.at))}</time></span>
      </Link></li>)}
      {moreMeals > 0 ? <li className="pk-more" data-rise="" style={d(`${Math.min(meals.length, 5) * 0.05}s`)}><AppTileLink appPage={localizePath(locale, '/app')} surface="place-tile" carry={carry} label={`${nav('getApp')}, ${allMeals}`}>
        <span className={moreLabel.length > 4 ? 'pk-more-n long' : 'pk-more-n'} aria-hidden="true">{moreLabel}</span>
        <b>{nav('getApp')}</b>
        <span>{allMeals}</span>
      </AppTileLink></li> : null}
    </ul>
  )
}

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { localizePath } from '@/i18n/paths'
import type { StoreSurface } from '@/lib/store-campaign'
import StoreButtons from './StoreButtons'

/**
 * Both asks in a list page's hero, the venue page's pattern (Devon, 18 Dec 2026, "Build 1, 2 and 8"): the
 * whole-site crawl found /places asked nothing until screen 30 of 32, /standings until screen 8. One orange button
 * for diners, one quiet line for owners. Words: Home.How.postMeal, Redesign.restaurant, PartnerRedesign.get_pro.
 */
export default function HeroAsk({ locale, surface }: { locale: string; surface: StoreSurface }) {
  const home = useTranslations('Home'); const redesign = useTranslations('Redesign'); const partner = useTranslations('PartnerRedesign')
  return <>
    <div className="btns hero-ask" data-rise="" style={{ '--d': '.2s' } as React.CSSProperties}>
      <StoreButtons location={surface} badges={false}>+ {home('How.postMeal')}</StoreButtons>
    </div>
    <p className="pk-own" data-rise="" style={{ '--d': '.26s' } as React.CSSProperties}>{redesign('restaurant')} <Link href={localizePath(locale, '/partner')}>{partner('get_pro')}</Link></p>
  </>
}

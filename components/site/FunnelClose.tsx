import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { localizePath } from '@/i18n/paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'
import { emphText } from '@/lib/emphasis'
import styles from './FunnelClose.module.css'

/**
 * The two-sided close that ends every page that has not been redesigned yet: places, standings, blog, story,
 * manifesto and press. Devon, 18 Dec 2026 ("Go ahead with A + B", website funnel audit in
 * output/site-audit-20261218/AUDIT.md). Diners get the homepage's closing ask, and venues get the partner page's one
 * action. Every word already exists elsewhere on the site: Agr.end.goBack and Agr.end.sub (home), Places.ownerTitle
 * and Places.ownerGain3 (venue pages), and PartnerRedesign.get_pro (partner page). Each side has one action
 * (Hick's law, as on /partner). `tone="cream"` is for pages whose last section is already peach (standings).
 */
export default function FunnelClose({ locale, surface, tone = 'peach' }: { locale: string; surface: StoreSurface; tone?: 'peach' | 'cream' }) {
  const agr = useTranslations('Agr')
  const places = useTranslations('Places')
  const partner = useTranslations('PartnerRedesign')
  return (
    <section className={`${styles.close} ${tone === 'cream' ? styles.cream : ''}`} aria-label={agr('end.goBack')}>
      <div className={styles.wrap}>
        <div className={styles.side}>
          <h2 className={styles.title}>{emphText(agr('end.goBack'), locale === 'id' ? 'Balik lagi' : 'Go back')}</h2>
          <p className={styles.sub}>{agr('end.sub')}</p>
          <div className={styles.stores}>
            <a href={APP_STORE_URL} data-surface={surface} target="_blank" rel="noopener"><img src="/redesign/app-store.svg" alt={agr('end.appStore')} width={156} height={52} loading="lazy" /></a>
            <a href={playStoreUrl(surface)} data-surface={surface} target="_blank" rel="noopener"><img src="/redesign/google-play-badge.png" alt={agr('end.googlePlay')} width={175} height={52} loading="lazy" /></a>
          </div>
        </div>
        <div className={styles.side}>
          <h2 className={styles.title}>{places('ownerTitle')}</h2>
          <p className={styles.sub}>{places('ownerGain3')}</p>
          <Link className={styles.btn} href={localizePath(locale, '/partner')}>{partner('get_pro')}</Link>
        </div>
      </div>
    </section>
  )
}

import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import DocPage, { slugId } from '@/components/site/DocPage'
import FunnelClose from '@/components/site/FunnelClose'
import StoreButtons from '@/components/site/StoreButtons'
import type { StoreSurface } from '@/lib/store-campaign'
import { CHECKED, type SwitchCopy } from './switch-copy'

/** A page for people looking for a replacement for another app: the site's document layout, the store buttons, the text. */
export default async function SwitchPage({ locale, path, surface, copy }: { locale: string; path: string; surface: StoreSurface; copy: SwitchCopy }) {
  const t = await getTranslations('Redesign')
  const date = new Date(CHECKED).toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return (
    <main id="main-content" className="sx">
      <SiteSchema locale={locale} page={{ path, name: copy.title, description: copy.metaDescription }} />
      <DocPage feature title={copy.title} lede={copy.lede} action={<StoreButtons location={surface} badges={false}>{t('app')}</StoreButtons>}>
        {copy.sections.map(({ h, p, list, link }) => <section key={h}>
          <h2 id={slugId(h)}>{h}</h2>
          {p?.map(text => <p key={text}>{text}</p>)}
          {list ? <ul>{list.map(text => <li key={text}>{text}</li>)}</ul> : null}
          {link ? <p>{link.before}{link.href.startsWith('/')
            ? <Link href={link.href}>{link.text}</Link>
            : <a href={link.href} target="_blank" rel="noopener">{link.text}</a>}{link.after}</p> : null}
        </section>)}
        <p className="note">{copy.checked.replace('{date}', date)}</p>
        <p className="note">{copy.mark}</p>
      </DocPage>
      <FunnelClose locale={locale} surface={surface} />
    </main>
  )
}

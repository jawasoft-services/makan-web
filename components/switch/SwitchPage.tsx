import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import DocPage, { slugId } from '@/components/site/DocPage'
import FunnelClose from '@/components/site/FunnelClose'
import StoreButtons from '@/components/site/StoreButtons'
import { localPhoto } from '@/lib/local-photo'
import type { StoreSurface } from '@/lib/store-campaign'
import { CHECKED, type SwitchCopy } from './switch-copy'

/** A real meal photo already on the site. Decorative here, so it has no alt text: the words do not describe it. */
export type SwitchPhoto = '/redesign/prawns.jpg' | '/redesign/tiramisu.jpg' | '/redesign/chicken-rice.jpg'

/** A page that moves people from another app: one button, one photo, the reasons, then how to start. */
export default async function SwitchPage({ locale, path, surface, copy, photo }: { locale: string; path: string; surface: StoreSurface; copy: SwitchCopy; photo: SwitchPhoto }) {
  const t = await getTranslations('Redesign')
  const date = new Date(CHECKED).toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const { why, start, source } = copy
  return (
    <main id="main-content" className="sx sw">
      <SiteSchema locale={locale} page={{ path, name: copy.title, description: copy.metaDescription }} />
      <DocPage feature title={copy.title} lede={copy.lede} action={<>
        <StoreButtons location={surface} badges={false}>{t('app')}</StoreButtons>
        <p className="under">{copy.under}</p>
      </>} side={<Image className={photo === '/redesign/tiramisu.jpg' ? 'ph right' : 'ph'} src={localPhoto(photo, 420)} alt="" width={1024} height={1024} loading="eager" fetchPriority="high" />}>
        <section>
          <h2 id={slugId(why.h)}>{why.h}</h2>
          <ul className="doc-steps">{why.points.map(({ b, text }) => <li key={b}><b>{b}</b>{text}</li>)}</ul>
        </section>
        <section>
          <h2 id={slugId(start.h)}>{start.h}</h2>
          <ol>{start.steps.map(text => <li key={text}>{text}</li>)}</ol>
          <p>{start.limit}</p>
        </section>
        {source ? <p className="note">{source.before}<a href={source.href} target="_blank" rel="noopener">{source.text}</a>{source.after}</p> : null}
        <p className="note">{copy.checked.replace('{date}', date)}</p>
        <p className="note">{copy.mark}</p>
      </DocPage>
      <FunnelClose locale={locale} surface={surface} />
    </main>
  )
}

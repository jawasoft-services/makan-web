import { getTranslations, setRequestLocale } from 'next-intl/server'
import { HOME_PREVIEW } from '@/lib/home-preview'
import { journeyMetadata } from '@/components/journey/chapters'
import { Journey } from '@/components/journey/Journey'
import SimpleMaitred from '@/components/home/SimpleMaitred'
import { createPageMetadata } from '@/lib/site-metadata'

type Props = {params: Promise<{locale: string}>}
export const revalidate = 60
export async function generateMetadata({params}: Props) {
  const { locale } = await params
  if (HOME_PREVIEW) return journeyMetadata(locale, 'maitre-d')
  const t = await getTranslations({ locale, namespace: 'MaitredPage' })
  const meta = createPageMetadata({ title: t('metaTitle'), description: t('metaDescription'), path: locale === 'id' ? '/id/maitre-d' : '/maitre-d', locale })
  return { ...meta, description: t('picksDescription') }
}
// Devon, 16 Dec 2026 ("maitre d … should open on new screens, with maitre d explaining the feature and showing all the
// maitre d's picks at all restaurants"): the site's Maître d’ page (SimpleMaitred). The camera-roll review build keeps
// its Journey chapter.
export default async function MaitreD({params}: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  if (HOME_PREVIEW) return <Journey locale={locale} episode="maitre-d" />
  return <SimpleMaitred locale={locale} />
}

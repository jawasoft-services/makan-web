import type { Metadata } from 'next'
import { setRequestLocale } from 'next-intl/server'
import SwitchPage from '@/components/switch/SwitchPage'
import { zomatoIndonesia } from '@/components/switch/switch-copy'
import { createPageMetadata } from '@/lib/site-metadata'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const copy = zomatoIndonesia[locale === 'id' ? 'id' : 'en']
  return createPageMetadata({ title: copy.metaTitle, description: copy.metaDescription, path: locale === 'id' ? '/id/zomato-indonesia' : '/zomato-indonesia', type: 'article', locale })
}

export default async function ZomatoIndonesiaPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  return <SwitchPage locale={locale} path="/zomato-indonesia" surface="switch-zomato" photo="/redesign/chicken-rice.jpg" copy={zomatoIndonesia[locale === 'id' ? 'id' : 'en']} />
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import SwitchPage from '@/components/switch/SwitchPage'
import { beliAlternative } from '@/components/switch/switch-copy'
import { createPageMetadata } from '@/lib/site-metadata'

/** English only, so it is not an Indonesian route: proxy.ts sends /id/beli-alternative to this address. */
export function generateMetadata(): Metadata {
  return createPageMetadata({ title: beliAlternative.metaTitle, description: beliAlternative.metaDescription, path: '/beli-alternative', type: 'article' })
}

export default async function BeliAlternativePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== 'en') notFound()
  setRequestLocale(locale)
  return <SwitchPage locale={locale} path="/beli-alternative" surface="switch-beli" photo="/redesign/prawns.jpg" copy={beliAlternative} />
}

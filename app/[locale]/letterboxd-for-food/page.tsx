import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import SwitchPage from '@/components/switch/SwitchPage'
import { letterboxdForFood } from '@/components/switch/switch-copy'
import { createPageMetadata } from '@/lib/site-metadata'

/** English only, so it is not an Indonesian route: proxy.ts sends /id/letterboxd-for-food to this address. */
export function generateMetadata(): Metadata {
  return createPageMetadata({ title: letterboxdForFood.metaTitle, description: letterboxdForFood.metaDescription, path: '/letterboxd-for-food', type: 'article' })
}

export default async function LetterboxdForFoodPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== 'en') notFound()
  setRequestLocale(locale)
  return <SwitchPage locale={locale} path="/letterboxd-for-food" surface="switch-letterboxd" photo="/redesign/tiramisu.jpg" copy={letterboxdForFood} />
}

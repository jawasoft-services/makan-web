import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import { HOME_PREVIEW } from '@/lib/home-preview'
import OperatorJourney from '@/components/partner/OperatorJourney'

export const metadata: Metadata = {
  title: 'Makan Pro',
  robots: { index: false, follow: false },
}

export default async function MakanProPage({ params }: { params: Promise<{ locale: string }> }) {
  if (!HOME_PREVIEW) notFound()
  const { locale } = await params
  setRequestLocale(locale)
  return <OperatorJourney locale={locale} pro />
}

import { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import ContactForm from './ContactForm'
import { createPageMetadata } from '@/lib/site-metadata'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Contact' })
  return createPageMetadata({
    title: t('metaTitle'),
    description: t('metaDescription'),
    path: locale === 'id' ? '/id/contact' : '/contact',
    locale,
  })
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Contact' })
  return (
    <main id="main-content" className="sx">
      <ContactForm />
      <SiteSchema locale={locale} page={{
        path: '/contact', type: 'ContactPage', name: t('metaTitle'), description: t('metaDescription'),
      }} />
    </main>
  )
}

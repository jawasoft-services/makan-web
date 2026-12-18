import { notFound } from 'next/navigation'
import { HOME_PREVIEW } from '@/lib/home-preview'
import { episodes, journeyMetadata } from '@/components/journey/chapters'
import { Journey } from '@/components/journey/Journey'

type Props = {params: Promise<{locale: string; chapter: string}>}
export const dynamicParams = false
export const revalidate = 60
export function generateStaticParams() {
  return episodes.filter(key => key !== 'maitre-d').map(chapter => ({chapter}))
}
async function resolve({params}: Props) {
  const {locale, chapter} = await params
  const current = episodes.find(key => key === chapter)
  if (!HOME_PREVIEW || !current || current === 'maitre-d') notFound()
  return {locale, current}
}
export async function generateMetadata(props: Props) {
  const { locale, current } = await resolve(props)
  return journeyMetadata(locale, current)
}
export default async function Chapter(props: Props) {
  const { locale, current } = await resolve(props)
  return <Journey locale={locale} episode={current} />
}

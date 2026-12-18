import { notFound } from 'next/navigation'
import { HOME_PREVIEW } from '@/lib/home-preview'
import { journeyMetadata } from '@/components/journey/chapters'
import { Journey } from '@/components/journey/Journey'

type Props = {params: Promise<{locale: string}>}
export const revalidate = 60
export async function generateMetadata({params}: Props) {
  return HOME_PREVIEW ? journeyMetadata((await params).locale, 'get') : {}
}
export default async function Download({params}: Props) {
  if (!HOME_PREVIEW) notFound()
  return <Journey locale={(await params).locale} download />
}

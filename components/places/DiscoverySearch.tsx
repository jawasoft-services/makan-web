import HomeSearch from '@/components/home/regular/HomeSearch'
import { discoveryData } from '@/lib/home-discovery-data'
import { HOME_PREVIEW } from '@/lib/home-preview'

export default async function DiscoverySearch({ locale }: { locale: string }) {
  if (!HOME_PREVIEW) return null
  const { search } = await discoveryData(locale)
  return <HomeSearch locale={locale} {...search} />
}

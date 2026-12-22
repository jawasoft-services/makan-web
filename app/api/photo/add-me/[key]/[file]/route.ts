import { addMePhotos } from '@/lib/add-me'
import { storageSource } from '@/lib/photo'
import { servePhotoRow } from '@/lib/photo-serve'
import { PhotoBusy, type PhotoSource } from '@/lib/photo-source'
import { readPublicProfile } from '@/lib/public-profile'
import { PROFILE_KEY } from '@/lib/public-profile-data'
import { profilePagesOn } from '@/lib/share-v2'
import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'

export const runtime = 'nodejs'

/**
 * /api/photo/add-me/<profile key>/<mark>.jpg — the picture in an "Add me" message (Devon, 22 Dec 2026, option 5F): up to
 * three of the person's public meals side by side. The address names the person's public key and a mark of which meals
 * are in it (lib/add-me.ts), so a changed set gets a new address and the CDN keeps each one. Any other mark is a 404: a
 * script cannot make one person's picture be drawn again and again. The profile load is the page's own, so an account
 * with no public page has no picture.
 */
export async function GET(request: Request, { params }: { params: Promise<{ key: string; file: string }> }) {
  const { key, file } = await params
  return servePhotoRow(request, async (mayRead) => {
    if (!profilePagesOn() || !PROFILE_KEY.test(key) || !/^[0-9a-f]{10}\.jpg$/.test(file)) return null
    if (!mayRead()) throw new PhotoBusy()
    const profile = await readPublicProfile(key)
    const picture = profile ? addMePhotos(profile) : null
    if (!picture || file !== `${picture.mark}.jpg`) return null
    return picture.meals.flatMap((meal): PhotoSource[] => {
      if (WEBSITE_FIXTURES) return [{ local: meal.imageURL }]
      const remote = storageSource(meal.imageURL)
      return remote ? [{ remote }] : []
    })
  })
}

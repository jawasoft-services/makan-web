import 'server-only'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withImageSlot } from '@/lib/image-slots'
import { PHOTO_MAX_PIXELS } from '@/lib/photo'
import { download } from '@/lib/photo-serve'
import { mealPhotoSource, type PhotoSource } from '@/lib/photo-source'
import type { MealMap } from '@/lib/meal-map-data'

/**
 * One small sheet of every map pin's photo (Devon, 16 Dec 2026: "can we optimise loading all the meals for mobile,
 * they can be low res just something needs to fill all the pills"). Each pin's photo is a TILE x TILE square on a
 * grid, in the order the pins carry photos in /api/meal-map, so one download fills every pin at once instead of
 * one request per pin. Made from each meal's small copy (the photo route's own source for small sizes), through
 * the same public gate (mealPhotoSource): a photo that may no longer be shown is left blank.
 *
 * The address names a version (a hash of the photo list): a sheet never changes once made, so the CDN keeps it,
 * and a new day's map gets a new address.
 */
export const SHEET_TILE = 40
const QUALITY = 50
const PARALLEL = 16

/** The pins' photo meal ids, in sheet order. */
export function sheetIds(map: MealMap): string[] {
  return map.venues.map((v) => v[4]).filter(Boolean)
}

export function sheetVersion(ids: readonly string[]): string {
  return createHash('sha256').update(ids.join(',')).digest('hex').slice(0, 16)
}

export const sheetColumns = (n: number) => Math.max(1, Math.ceil(Math.sqrt(n)))

const made = new Map<string, Promise<Buffer | null>>()

async function bytes(source: PhotoSource): Promise<Buffer | null> {
  return 'local' in source ? readFile(join(process.cwd(), 'public', source.local.slice(1))) : download(source.remote)
}

/** The sheet for these ids as WebP, or null when it could not be made. One build per version per instance. */
export function mealMapSheet(ids: readonly string[]): Promise<Buffer | null> {
  const version = sheetVersion(ids)
  const known = made.get(version)
  if (known) return known
  if (made.size > 4) made.clear() // only today's version matters
  const job = withImageSlot(async () => {
    const sharp = (await import('sharp')).default
    sharp.cache(false)
    const cols = sheetColumns(ids.length), rows = Math.ceil(ids.length / cols)
    const tiles: { input: Buffer; left: number; top: number }[] = []
    for (let start = 0; start < ids.length; start += PARALLEL) {
      await Promise.all(ids.slice(start, start + PARALLEL).map(async (id, k) => {
        const i = start + k
        try {
          const source = await mealPhotoSource(id, SHEET_TILE)
          const input = source && await bytes(source)
          if (!input) return
          const tile = await sharp(input, { limitInputPixels: PHOTO_MAX_PIXELS }).rotate()
            .resize(SHEET_TILE, SHEET_TILE, { fit: 'cover' }).toBuffer()
          tiles.push({ input: tile, left: (i % cols) * SHEET_TILE, top: Math.floor(i / cols) * SHEET_TILE })
        } catch { /* one photo missing leaves its tile blank */ }
      }))
    }
    if (!tiles.length) return null
    return sharp({ create: { width: cols * SHEET_TILE, height: rows * SHEET_TILE, channels: 3, background: '#efe9df' } })
      .composite(tiles).webp({ quality: QUALITY }).toBuffer()
  }, { maxWaitMs: 30_000 }).catch(() => null)
  made.set(version, job)
  // A failed build is not kept: the next request tries again.
  void job.then((out) => { if (!out) made.delete(version) })
  return job
}

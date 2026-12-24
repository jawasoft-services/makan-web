import { WEBSITE_FIXTURES, fixtureClaim } from '@/lib/website-fixtures'
import 'server-only'
import { createHash } from 'node:crypto'
import { claimJoinTarget } from '@/lib/claim-join'
import { unstable_cache } from 'next/cache'
import { getDb } from '@/lib/firebase-admin'
import { getPickedPlaceId, getPlaceIndex } from '@/lib/place-directory'
import { venueName } from '@/lib/venue-name'

/**
 * RM20363 — claim links (makanofficial.com/claim/<token>), minted by the app
 * repo's prepare-venue tool (munchies-rn functions/venuePrep). The token picks
 * one venue; the page grants nothing and proves no ownership.
 *
 * Three reads per token at most every five minutes: the link, the venue record
 * and whether an approved business owns the place. Names and areas come from
 * the prep sheet or the venue record, never stored from Google (RM20225).
 */
export const CLAIM_TOKEN_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{6,12}$/

export interface ClaimVenue {
  token: string
  placeId: string
  name: string
  area: string
  mealCount: number
  claimed: boolean
  /** True when a prepared claim link exists, so the app can open on the venue; otherwise the owner finds it in the app. */
  appLink: boolean
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export function isClaimToken(value: string): boolean {
  return value.length <= 73 && CLAIM_TOKEN_PATTERN.test(value)
}

async function readClaimVenue(token: string): Promise<ClaimVenue | null> {
  if (WEBSITE_FIXTURES) return fixtureClaim(token)
  const db = getDb()
  if (!db) return null
  const link = await db.collection('claimLinks').doc(token).get()
  let placeId = text(link.data()?.placeId)
  let fallback: { name: string; city: string | null; meals: number } | null = null
  if (!placeId) {
    // RM20364 — a venue nobody prepared still has a public page: its slug is a claim path too, from the cached index.
    const entry = (await getPlaceIndex()).find((place) => place.slug === token)
    // A place with a Makan pick and no meal has a page but is not in the index; its name comes from the venue record.
    const picked = entry ? null : await getPickedPlaceId(token)
    if (!entry && !picked) return null
    placeId = entry?.placeId ?? picked ?? ''
    fallback = { name: entry?.name ?? '', city: entry?.city ?? null, meals: entry?.meals ?? 0 }
  }
  const [restaurant, businesses] = await Promise.all([
    db.collection('restaurants').doc(placeId).get(),
    db.collection('businesses').where('placeProviderId', '==', placeId).select('placeProviderId').limit(1).get(),
  ])
  const venue = restaurant.exists ? restaurant.data() ?? {} : null
  // A moved or retired venue must not offer a claim on its old identity.
  if (venue && (venue.state === 'tombstone' || venue.state === 'unresolved' || venue.replacedByCanonicalPlaceId
    || (typeof venue.canonicalPlaceId === 'string' && venue.canonicalPlaceId !== placeId))) return null
  const count = venue?.publicMealCount
  const hasCount = Number.isSafeInteger(count) && count >= 0
  // A directory-backed claim can predate the restaurant projection. Its known
  // public meal count is better evidence than presenting a missing field as zero.
  const listedCount = hasCount ? undefined : fallback?.meals
    ?? (await getPlaceIndex()).find((place) => place.placeId === placeId)?.meals
  return {
    token,
    placeId,
    name: venueName(text(venue?.displayName) || text(link.data()?.displayName) || fallback?.name || ''),
    area: text(link.data()?.area) || fallback?.city || '',
    mealCount: hasCount ? count : Number.isSafeInteger(listedCount) && Number(listedCount) > 0 ? Number(listedCount) : 0,
    claimed: !businesses.empty,
    appLink: !fallback,
  }
}

export function getClaimVenue(token: string): Promise<ClaimVenue | null> {
  if (!isClaimToken(token)) return Promise.resolve(null)
  return unstable_cache(() => readClaimVenue(token), ['makan-claim-venue', 'v2', token], { revalidate: 300 })()
}

/**
 * RM20616 venue onboarding D, S7: the person behind a join link, for the join title "{name} added you to {place}".
 * The invite is read by the hash the server keys it on (munchies-rn functions/ownerQr/ownerQr.js ownerInviteId and
 * functions/team/ids.js tokenHash); the token itself is never stored, cached or logged here. One read per invite at
 * most every five minutes. The app checks the invite again when it opens, so a stale copy only changes the title.
 */
const INVITE_LINK_TOKEN = /^[A-Za-z0-9_-]{22}$/
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

export interface ClaimJoinInvite {
  inviterFirstName: string | null
}

interface StoredInvite {
  status: string
  kind: string
  silent: boolean
  claimToken: string
  placeId: string
  createdBy: string
  expiresAtMs: number | null
  inviterFirstName: string
}

const millisOf = (value: unknown): number | null =>
  value && typeof (value as { toMillis?: unknown }).toMillis === 'function' ? (value as { toMillis: () => number }).toMillis() : null

function stored(data: Record<string, unknown> | undefined): StoredInvite | null {
  if (!data) return null
  return {
    status: text(data.status), kind: text(data.kind), silent: data.silent === true, claimToken: text(data.claimToken),
    placeId: text(data.placeId), createdBy: text(data.createdBy), expiresAtMs: millisOf(data.expiresAt),
    inviterFirstName: text(data.inviterFirstName).slice(0, 40),
  }
}

async function readOwnerInvite(id: string): Promise<StoredInvite | null> {
  const db = getDb()
  if (!db) return null
  const snapshot = await db.collection('ownerInvites').doc(id).get()
  return snapshot.exists ? stored(snapshot.data()) : null
}

async function readHelperInvite(tokenHash: string): Promise<StoredInvite | null> {
  const db = getDb()
  if (!db) return null
  const page = await db.collection('teamInvites').where('tokenHash', '==', tokenHash).limit(1).get()
  return page.empty ? null : stored(page.docs[0].data())
}

/** The join's inviter while the invite is open for this venue, else null (unknown, used, expired, another venue, unreadable). */
export async function getClaimJoinInvite(venue: ClaimVenue, join: string | null): Promise<ClaimJoinInvite | null> {
  const target = claimJoinTarget(join)
  if (!target || !INVITE_LINK_TOKEN.test(target.token) || WEBSITE_FIXTURES) return null
  try {
    const now = Date.now()
    if (target.kind === 'owner') {
      // An owner invite joins an unclaimed venue only, and names the claim token it was made for.
      if (venue.claimed) return null
      const id = sha256(`owner-invite\n${target.token}`)
      const invite = await unstable_cache(() => readOwnerInvite(id), ['makan-claim-join', 'owner', 'v1', id], { revalidate: 300 })()
      const open = invite && invite.status === 'open' && invite.claimToken === venue.token && invite.createdBy
        && invite.expiresAtMs !== null && now < invite.expiresAtMs
      return open ? { inviterFirstName: invite.inviterFirstName || null } : null
    }
    const hash = sha256(`team-invite\n${target.token}`)
    const invite = await unstable_cache(() => readHelperInvite(hash), ['makan-claim-join', 'helper', 'v1', hash], { revalidate: 300 })()
    const open = invite && invite.kind === 'link' && !invite.silent && invite.status === 'open' && invite.placeId === venue.placeId
      && invite.expiresAtMs !== null && now < invite.expiresAtMs
    return open ? { inviterFirstName: invite.inviterFirstName || null } : null
  } catch {
    // Silent: the page shows the venue as it is, and the app still opens the join from the carried link.
    return null
  }
}

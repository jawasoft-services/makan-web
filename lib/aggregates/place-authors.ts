import type { Firestore } from 'firebase-admin/firestore'
import { accountDeletionFencePath, placeAuthorVerdict, type AuthorVerdict } from '../profile-visibility'
import { AGE_FIELDS, USER_FIELDS } from '../public-profile-data'

/**
 * Security audit, 30 Nov 2026: whose meals a restaurant page may list, and whom it may name.
 * The page used to name every public meal's author from their `users` document alone (or an old
 * saved handle), with the meal's date. Now an author's meals are listed only when the account may
 * appear on a public page (in good standing, old enough, not being deleted: `mayAppearOnPublicPage`,
 * the check the meal and profile pages make), and the author is named only when they have a public
 * profile and "Let venues see my profile" is on. A venue reads its own page, and a diner who turned
 * that off is never named to it. Their meal stays, unnamed.
 */

const documentId = (value: string) => value.length > 0 && value.length <= 1500 && !value.includes('/')

/** Four reads per author (account, age record, deletion fence, venue visibility), 100 authors per batch. */
export async function judgeAuthors(db: Firestore, uids: readonly string[], currentYear: number): Promise<Map<string, AuthorVerdict>> {
  const out = new Map<string, AuthorVerdict>()
  const ids = [...new Set(uids)].filter(documentId)
  for (const uid of uids) if (!documentId(uid)) out.set(uid, { appear: false, handle: '' })
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    const refs = chunk.flatMap((uid) => [
      db.doc(`users/${uid}`), db.doc(`users/${uid}/private/age`), db.doc(accountDeletionFencePath(uid)), db.doc(`users/${uid}/maitredSettings/venueVisibility`),
    ])
    const snaps = await db.getAll(...refs, { fieldMask: [...USER_FIELDS, ...AGE_FIELDS, 'enabled'] })
    chunk.forEach((uid, k) => {
      const [user, age, fence, visibility] = snaps.slice(k * 4, k * 4 + 4)
      out.set(uid, placeAuthorVerdict(user.data(), age.data(), fence.exists, visibility.data(), currentYear))
    })
  }
  return out
}

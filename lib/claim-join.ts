/*
 * RM20616 venue onboarding D, website part W. Join links ride on the claim path: an owner invite is
 * makanofficial.com/claim/<venueToken>?join=o_<token>, a helper invite ?join=h_<token> (munchies-rn
 * functions/ownerQr/ownerQr.js, functions/team/invites.js). The join is a bearer token: it goes only into the
 * Play install referrer, the iPhone clipboard copy and the app's own link, never into analytics or a log.
 * Pure, so the claim page and its client store button share it.
 */

/** The app's own check (munchies-rn utils/claimJoin.ts CLAIM_JOIN_PATTERN): the prefix and the token's shape. */
const CLAIM_JOIN_PATTERN = /^[oh]_[A-Za-z0-9_-]{16,128}$/

/** The one-pager QR's token (/claim/find, /id/claim/find). A real claim token always ends in `-<hex>`. */
export const CLAIM_FIND_TOKEN = "find"

/** The claim link's origin, as the app's prepare tool mints it (munchies-rn functions/venuePrep/claimLink.js). */
const CLAIM_LINK_ORIGIN = "https://www.makanofficial.com"

/** The page's `join`, when it has the shape the app accepts; anything else (a list, a typo, another prefix) is dropped. */
export function claimJoin(value: unknown): string | null {
  const join = Array.isArray(value) ? null : value
  return typeof join === "string" && CLAIM_JOIN_PATTERN.test(join) ? join : null
}

/** Which invite a join names, and its token without the prefix. */
export function claimJoinTarget(join: string | null): { kind: "owner" | "helper"; token: string } | null {
  const valid = claimJoin(join)
  return valid ? { kind: valid.startsWith("o_") ? "owner" : "helper", token: valid.slice(2) } : null
}

const joinQuery = (join: string | null) => {
  const valid = claimJoin(join)
  return valid ? `?join=${encodeURIComponent(valid)}` : ""
}

/** The claim link carried through the install (Play referrer, iPhone clipboard), with its join when there is one. */
export function claimCarryLink(token: string, join: string | null): string {
  return `${CLAIM_LINK_ORIGIN}/claim/${encodeURIComponent(token)}${joinQuery(join)}`
}

/** "I already have Makan": the app's scheme, since a universal link tapped on its own website stays in the browser. */
export function claimAppLink(token: string, join: string | null): string {
  return `makanapp://claim/${encodeURIComponent(token)}${joinQuery(join)}`
}

// What a table invite may show without the app: its state, and the host's name and photo while it is live.
// The preview API (app/api/table-invite/preview/route.ts) checks the invite's secret before it answers; the photo
// route serves the host's photo by the invite's public id alone (lib/photo-source.ts), since the secret travels only
// in the link's fragment and a POST body, never in an address.

export const TABLE_CONSENT_VERSION = 2

/** active, or why not. The same answer for the preview and for the host's photo. */
export function tableInviteState(data: Record<string, unknown>, now: number): string {
  if (data.consentVersion !== TABLE_CONSENT_VERSION) return "invalid"
  if (data.status === "revoked") return "revoked"
  if (data.status === "full") return "full"
  const expiresAt = data.expiresAt as { toMillis?: () => number } | undefined
  const expiresAtMs = expiresAt?.toMillis?.()
  if (!Number.isFinite(expiresAtMs) || Number(expiresAtMs) <= now) return "expired"
  return data.status === "active" ? "active" : "invalid"
}

/** The host photo's stored address while the invite is live, else "". Server use only: never sent to a browser. */
export function tableInviteHostAvatar(data: Record<string, unknown> | undefined, now: number): string {
  if (!data || tableInviteState(data, now) !== "active") return ""
  return typeof data.hostAvatarUrl === "string" ? data.hostAvatarUrl.slice(0, 2048) : ""
}

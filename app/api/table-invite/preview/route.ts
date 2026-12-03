import { WEBSITE_FIXTURES, FIXTURE_STATE, fixtureTableInvite } from '@/lib/website-fixtures'
import crypto from "node:crypto"
import { NextResponse } from "next/server"
import { getDb } from "@/lib/firebase-admin"
import { rateLimited } from "@/lib/rate-limit"
import {
  ALLOWED_ORIGINS,
  isAllowedOrigin,
  parseSafeJson,
} from "@/lib/api-validation"
import { isOwnPhoto, subjectPhotoUrl } from "@/lib/photo"
import { tableInviteState } from "@/lib/table-invite"

export const runtime = "nodejs"

const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{12}$/
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/
// One invite page makes one preview call; each costs a Firestore read.
const LIMIT = { burst: 30, perMinute: 30 }

type PreviewBody = {
  publicId?: unknown
  secret?: unknown
}

const json = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  })

const invalidPreview = () => json({
  state: "invalid",
  hostDisplayName: "",
  hostAvatarUrl: "",
  expiresAt: null,
})

const hashSecret = (secret: string): Buffer =>
  crypto.createHash("sha256").update(secret).digest()

const secretMatches = (storedHex: unknown, secret: string): boolean => {
  if (typeof storedHex !== "string" || !/^[a-f0-9]{64}$/i.test(storedHex)) return false
  const stored = Buffer.from(storedHex, "hex")
  const candidate = hashSecret(secret)
  return stored.length === candidate.length && crypto.timingSafeEqual(stored, candidate)
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request, ALLOWED_ORIGINS)) return json({ error: "Forbidden." }, 403)
  if (rateLimited(request, "table-invite-preview", LIMIT)) return json({ error: "Too many requests." }, 429)

  const body = await parseSafeJson<PreviewBody>(request, 1024)
  if (
    !body
    || typeof body.publicId !== "string"
    || typeof body.secret !== "string"
    || !PUBLIC_ID_PATTERN.test(body.publicId)
    || !SECRET_PATTERN.test(body.secret)
  ) {
    return invalidPreview()
  }

  try {
    let data: Record<string, unknown>
    if (WEBSITE_FIXTURES) {
      if (FIXTURE_STATE === "unavailable") return json({ error: "Invite preview is unavailable." }, 503)
      const fixture = fixtureTableInvite(body.publicId)
      if (!fixture) return invalidPreview()
      data = fixture
    } else {
      const db = getDb()
      if (!db) return json({ error: "Invite preview is unavailable." }, 503)
      const snap = await db.doc(`tableInvites/${body.publicId}`).get()
      if (!snap.exists) return invalidPreview()
      data = snap.data() as Record<string, unknown>
    }
    if (!secretMatches(data.tokenHash, body.secret)) return invalidPreview()

    const state = tableInviteState(data, Date.now())
    if (state !== "active") {
      return json({ state, hostDisplayName: "", hostAvatarUrl: "", expiresAt: null })
    }

    const expiresAt = data.expiresAt as { toDate?: () => Date } | undefined
    const displayName = typeof data.hostDisplayName === "string"
      ? data.hostDisplayName.trim().slice(0, 80)
      : "A Makan friend"
    // 3 Dec 2026: the host's photo by the invite's public id through /api/photo, never its Storage address. The
    // address carries no secret; the photo is served only while the invite is live (lib/photo-source.ts). A stored
    // address that is not one of Makan's own photos gives none, and the page shows the host's initials.
    const avatarUrl = isOwnPhoto(data.hostAvatarUrl, WEBSITE_FIXTURES) ? subjectPhotoUrl("table-host", body.publicId, 240) : ""

    return json({
      state,
      hostDisplayName: displayName || "A Makan friend",
      hostAvatarUrl: avatarUrl,
      expiresAt: expiresAt?.toDate?.().toISOString() || null,
    })
  } catch {
    // The credential and document path are intentionally omitted from logs.
    console.error("Table invite preview failed")
    return json({ error: "Invite preview is unavailable." }, 503)
  }
}

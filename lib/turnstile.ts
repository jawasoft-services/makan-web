import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import 'server-only'

// Fires at most once per function instance, like sheets-auth's warning.
let skipWarned = false

/**
 * Verifies a Cloudflare Turnstile token for the contact and partner forms.
 *
 * With TURNSTILE_SECRET_KEY unset the answer depends on where the code runs.
 * In local development the check is skipped and logged once, so forms keep
 * working. In a production build it fails: before 10 Dec 2026 a deployed site
 * without the variable let every submission through, so one script could use
 * up the day's send cap and block real enquiries (security audit, W1). With
 * the secret set, a missing, stale or forged token fails, and so does an
 * unreachable verifier: a spam control that fails open is not one. Tokens are
 * single-use; the client resets its widget after any failed submit.
 *
 * Deploy order: set TURNSTILE_SECRET_KEY and NEXT_PUBLIC_TURNSTILE_SITE_KEY
 * for the backend first. Without both, production refuses every submission.
 */
export async function turnstilePassed(token: unknown, remoteip: string): Promise<boolean> {
  if (WEBSITE_FIXTURES) return token === "fixture-turnstile-pass" || (!process.env.TURNSTILE_SECRET_KEY && token !== "fixture-turnstile-fail")
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) {
    const production = process.env.NODE_ENV === 'production'
    if (!skipWarned) {
      if (production) console.error('turnstile: TURNSTILE_SECRET_KEY not set in production; refusing every submission.')
      else console.warn('turnstile: TURNSTILE_SECRET_KEY not set; skipping bot verification.')
      skipWarned = true
    }
    return !production
  }
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteip !== 'unknown') body.set('remoteip', remoteip)
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    const data = (await res.json()) as { success?: boolean }
    return data.success === true
  } catch (err) {
    console.error('turnstile: verification request failed', err)
    return false
  }
}

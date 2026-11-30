/**
 * The caller's address. On App Hosting (the platform sets FIREBASE_CONFIG at run time) it is the
 * `x-fah-client-ip` header App Hosting's proxy sets, as lib/auth-action-limit.ts reads it. Without that
 * header it is the first X-Forwarded-For entry, as before: the client can write that one, so a script can
 * pose as many addresses (security audit, 30 Nov 2026), which is what the daily send cap is for. The
 * fallback is not the last hop because on App Hosting that is Google's proxy, and every visitor would
 * share one bucket.
 */
export function clientAddressFrom(headers: Headers, env: Record<string, string | undefined> = process.env): string {
  if (env.FIREBASE_CONFIG) {
    const platform = headers.get('x-fah-client-ip')?.trim()
    if (platform) return platform
  }
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || headers.get('x-real-ip') || 'unknown'
}

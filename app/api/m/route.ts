import { parseSafeJson, isAllowedOrigin, ALLOWED_ORIGINS } from '@/lib/api-validation'
import { rateLimited } from '@/lib/rate-limit'
import { cleanWebEvent, deviceClass } from '@/lib/web-event'

// One page view or press = one structured log line in Cloud Logging (read by
// scripts/website-traffic-report.mjs). Nothing is stored in a database and the IP address is
// never written. A busy reader presses maybe one control a second.
const LIMIT = { burst: 60, perMinute: 120 }
const NO_CONTENT = () => new Response(null, { status: 204 })

export async function POST(request: Request) {
  if (!isAllowedOrigin(request, ALLOWED_ORIGINS) || rateLimited(request, 'm', LIMIT)) return NO_CONTENT()
  const device = deviceClass(request.headers.get('user-agent') ?? '')
  const event = device ? cleanWebEvent(await parseSafeJson(request, 1024)) : null
  if (event) console.log(JSON.stringify({ severity: 'INFO', message: 'makan_web_event', makan_web_event: { ...event, device } }))
  return NO_CONTENT()
}

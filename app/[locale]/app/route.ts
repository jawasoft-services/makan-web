/**
 * RM20773 (Devon, 27 Nov 2026: "Get the Makan app needs to redirect to the highest converting CTA"):
 * /app is where every "Get the Makan app" link, the claim page button and the home page QR code point.
 * A phone goes straight to its own store, one step from installing; anything else lands on the home
 * page's store badges and QR code (/#get), as before.
 *
 * The App Hosting CDN forwards every request with the user agent "Google", so the server cannot tell
 * devices apart. This route returns an empty page whose one same-origin script (public/app-redirect.js,
 * allowed by script-src 'self') reads the device in the browser and redirects. Without JavaScript, the
 * meta refresh goes to /#get. The page is the same for everyone, so the CDN may cache it.
 *
 * Devon, 10 Dec 2026: the script also counts the visit on our own server before it redirects
 * (app_redirect_opened, never Google), in the builds where the rest of the site is counted (data-count).
 *
 * Devon, 13 Dec 2026: a link to /app unfurls as the home page's card. The head carries the home page's own
 * preview tags (its title, description and share image, from the same metadata), so no new words; the store
 * routing and the count are unchanged. Link previewers read these tags without running the script.
 */
import { getTranslations } from "next-intl/server"
import { HOME_PREVIEW } from "@/lib/home-preview"
import { previewPath } from "@/i18n/preview-paths"
import { DECISION_HOME } from "@/lib/decision-home"
import { APP_STORE_URL } from "@/lib/links"
import { createPageMetadata } from "@/lib/site-metadata"
import { appStoreUrl, playStoreUrl } from "@/lib/store-campaign"
import { measurementConfigured } from "@/lib/website-analytics"

export const dynamic = "force-static"
export function generateStaticParams() { return [{ locale: "en" }, { locale: "id" }] }

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** The home page's preview card (app/[locale]/page.tsx generateMetadata), written as plain head tags. */
async function homePreviewTags(locale: string): Promise<{ title: string; tags: string }> {
  const t = await getTranslations({ locale, namespace: DECISION_HOME ? "Decision.Metadata" : "Metadata.home" })
  const home = createPageMetadata({ title: t("title"), description: t("description"), path: locale === "id" ? "/id" : "/", locale })
  const og = home.openGraph as { title: string; description: string; url: string; siteName: string; locale: string; images: { url: string; width: number; height: number; alt: string }[] }
  const tw = home.twitter as { card: string; title: string; description: string; site: string; images: string[] }
  const image = og.images[0]
  const tags: [string, string, string][] = [
    ["name", "description", t("description")],
    ["property", "og:title", og.title],
    ["property", "og:description", og.description],
    ["property", "og:url", og.url],
    ["property", "og:site_name", og.siteName],
    ["property", "og:locale", og.locale],
    ["property", "og:type", "website"],
    ["property", "og:image", image.url],
    ["property", "og:image:width", String(image.width)],
    ["property", "og:image:height", String(image.height)],
    ["property", "og:image:alt", image.alt],
    ["name", "twitter:card", tw.card],
    ["name", "twitter:site", tw.site],
    ["name", "twitter:title", tw.title],
    ["name", "twitter:description", tw.description],
    ["name", "twitter:image", tw.images[0]],
  ]
  return { title: t("title"), tags: tags.map(([key, name, value]) => `<meta ${key}="${name}" content="${escapeHtml(value)}">`).join("") }
}

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const fallback = HOME_PREVIEW ? previewPath(locale, "/get-makan") : locale === "id" ? "/id#get" : "/#get"
  const android = playStoreUrl("app-redirect")
  const count = measurementConfigured() ? " data-count" : ""
  const preview = await homePreviewTags(locale)
  const html = `<!doctype html><html lang="${locale === "id" ? "id" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(preview.title)}</title>${preview.tags}<link rel="preconnect" href="${new URL(APP_STORE_URL).origin}"><link rel="preconnect" href="${new URL(android).origin}"><script src="/app-redirect.js" data-ios="${appStoreUrl("app-redirect")}" data-android="${android.replace(/&/g, "&amp;")}" data-fallback="${fallback}"${count}></script><noscript><meta http-equiv="refresh" content="0;url=${fallback}"></noscript></head><body style="background:#FFF7EE"></body></html>`
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=86400" } })
}

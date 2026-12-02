import type { MetadataRoute } from "next"

/**
 * Website photo protection (Devon, 2 Dec 2026). Three kinds of crawler, three answers:
 *
 *   AI_TRAINING_CRAWLERS  collect pages to train models. Refused the whole site: diners' meals are not
 *                         training material.
 *   ANSWER_CRAWLERS       search engines and the agents that fetch a page to answer a question or cite it
 *                         (a citation in an AI answer needs the bot to have read the page). Welcome to the
 *                         pages, not to the photo routes.
 *   PREVIEW_FETCHERS      the fetchers that draw a link's preview when someone shares a Makan link. They need
 *                         the preview picture, which is a photo route address, so they keep the whole site.
 *                         They index nothing.
 *
 * Every other crawler ("*") gets the pages and not the photos. Each photo response also carries
 * `X-Robots-Tag: noindex` (lib/photo-serve.ts), so a photo fetched anyway is not put in an image index.
 * A crawler obeys only the most specific group that names it, so the photo rule is repeated in each group.
 */
export const AI_TRAINING_CRAWLERS = ["GPTBot", "ClaudeBot", "anthropic-ai", "Google-Extended", "Applebot-Extended", "CCBot"]
export const ANSWER_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Applebot",
  "Bingbot",
  "Googlebot",
]
export const PREVIEW_FETCHERS = ["facebookexternalhit", "Facebot", "Twitterbot", "LinkedInBot", "WhatsApp", "Slackbot", "TelegramBot", "Discordbot"]
/** The photo routes: /api/photo serves diners' photos by meal id; /api/thumb is retired and answers 410. */
export const PHOTO_ROUTES = ["/api/photo/", "/api/thumb"]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PHOTO_ROUTES },
      ...ANSWER_CRAWLERS.map((userAgent) => ({ userAgent, allow: "/", disallow: PHOTO_ROUTES })),
      ...PREVIEW_FETCHERS.map((userAgent) => ({ userAgent, allow: "/" })),
      ...AI_TRAINING_CRAWLERS.map((userAgent) => ({ userAgent, disallow: "/" })),
    ],
    sitemap: "https://www.makanofficial.com/sitemap.xml",
  }
}

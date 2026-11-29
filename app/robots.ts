import type { MetadataRoute } from "next"

// Everything is open, and the AI search crawlers are named on purpose: a
// citation in an AI answer needs the bot to have read the page. The search and
// user-fetch agents (OAI-SearchBot, Claude-SearchBot, Claude-User,
// Perplexity-User, Applebot) are the ones that fetch pages for answers.
export const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "anthropic-ai",
  "Google-Extended",
  "Applebot",
  "Applebot-Extended",
  "Bingbot",
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: "/" })),
    ],
    sitemap: "https://www.makanofficial.com/sitemap.xml",
  }
}

import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const isDev = process.env.NODE_ENV === "development";
const contentSecurityPolicy = [
  "default-src 'self'",
  // Cloudflare Turnstile (contact and partner forms) loads from, and renders
  // its challenge in a frame from, challenges.cloudflare.com.
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.googletagmanager.com https://cdn.apple-mapkit.com${isDev ? " 'unsafe-eval'" : ""}`,
  "script-src-attr 'none'",
  // Framer Motion and React style props require inline styles. Script execution
  // remains strict in production; styles cannot execute JavaScript.
  "style-src 'self' 'unsafe-inline'",
  // OpenStreetMap tiles for the maps, and Google Places photos for restaurant
  // heroes (lh3.googleusercontent.com). Diners' photos and share cards come from
  // this site's own /api/photo ('self'): since 3 Dec 2026 no page names a
  // Firebase Storage address, so that host is allowed nowhere.
  // Apple Maps for the homepage's map phone (components/home/trio-apple-map.ts): MapKit JS loads from
  // cdn.apple-mapkit.com and draws Apple's tiles, fonts and labels from apple-mapkit.com and ls.apple.com.
  "img-src 'self' blob: data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://lh3.googleusercontent.com https://*.apple-mapkit.com https://*.ls.apple.com",
  "font-src 'self' data: https://*.apple-mapkit.com",
  "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://*.apple-mapkit.com https://*.ls.apple.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  "upgrade-insecure-requests",
].join("; ");

// Security response headers applied to every route.
const securityHeaders = [
  // Clickjacking protection (legacy header for older browsers).
  { key: "X-Frame-Options", value: "DENY" },
  // Block MIME-type sniffing.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Limit referrer leakage on cross-origin navigation.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Force HTTPS for 1 year + apply to subdomains. No `preload` so we can
  // roll back without going through the preload-list removal process.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  // Deny powerful browser APIs we don't use.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // Next's static App Router output includes inline RSC bootstrap scripts.
  // Allow those while blocking inline event handlers, eval and third-party JS.
  // A nonce would disable static rendering/ISR and CDN caching for every page.
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  // Keep private review builds independent of the production App Hosting backend.
  output: 'standalone',
  experimental: { globalNotFound: true },
  // The oldest a cached page may be served (seconds). Past it, the next visitor waits for a fresh
  // render instead of getting a stale copy. Next's default is a year, which let a page nobody had
  // opened for weeks show weeks-old meals and Maître d' seats. Devon, 11 Dec 2026: pages may show
  // changes a few minutes late, no more. The CDN keeps a page for its own `revalidate` (s-maxage).
  expireTime: 300,
  env: { NEXT_PUBLIC_MAKAN_WEBSITE_FIXTURES: process.env.MAKAN_WEBSITE_FIXTURES === "1" ? "1" : "0" },
  // Fixture caches and HTML must never become production output.
  // MAKAN_FIXTURES_DIST_SUFFIX (letters/digits only) lets a second local fixtures server or build
  // run beside the first; it can only ever name a .next-fixtures* folder.
  distDir: process.env.MAKAN_WEBSITE_FIXTURES === "1"
    ? `.next-fixtures${/^[a-z0-9]{1,12}$/i.test(process.env.MAKAN_FIXTURES_DIST_SUFFIX ?? "") ? `-${process.env.MAKAN_FIXTURES_DIST_SUFFIX}` : ""}`
    : ".next",
  // This repository lives below a user-level lockfile; pin tracing to the
  // actual app so Next does not infer the home directory as the build root.
  outputFileTracingRoot: process.cwd(),
  // The share images read public/fonts from disk, so tracing would put a
  // partial public/ in the standalone output. Firebase App Hosting's adapter
  // then skips copying the real public/ (it only copies missing top-level
  // entries), and every static file 404s. Leave public/ to the adapter.
  outputFileTracingExcludes: {
    "*": ["public/**"],
  },
  images: {
    // The Hobby quota is capped at 5,000 billed transformations. This site is
    // deliberately image-heavy, so width variants from /_next/image exhausted
    // the allowance and began erroring. Serve browser-ready variants generated
    // at build time instead. next/image still provides layout, lazy loading and
    // priority hints for the remaining small/dynamic images, but never calls
    // Vercel's transformer.
    unoptimized: true,
  },
  async headers() {
    return [
      {
        // Versioned, build-generated assets. Bump the v1 directory if their
        // visual contents change so a year-long browser cache stays safe.
        source: "/static-images/v1/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/invite/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/id/invite/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/claim/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/id/claim/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        // RM20320 — a taste-match link carries its key in the path.
        source: "/taste/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/id/taste/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        // RM20616 helper link — a helper invite link carries its bearer token in the path. English only: no /id/help page.
        source: "/help/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
  // 301 the stale pre-launch URLs Google still has indexed (GSC "Not found 404",
  // 2026-06-19) to their live equivalents — clears the 404s and preserves any
  // link equity (e.g. from old backlinks).
  async redirects() {
    return [
      { source: "/join-the-waitlist", destination: "/", permanent: true },
      { source: "/tou", destination: "/tos", permanent: true },
      { source: "/success", destination: "/", permanent: true },
      { source: "/privacy", destination: "/privacy-policy", permanent: true },
      // The home's #story chapter left the home page (Direction A, 14 Dec 2026): /about is the story page now.
      { source: "/about", destination: "/story", permanent: true },
      // RM20773 folded /maitre-d into the home page (26 Nov 2026); Devon, 16 Dec 2026, gave it its own page again
      // (app/[locale]/maitre-d), so it no longer redirects to /#c3b.
      // /app and /id/app are a route (app/[locale]/app/route.ts): a phone goes straight to its own store.
      // /press used to redirect to /story; it is now its own page (RM20514).
    ];
  },
};

export default withNextIntl(nextConfig);

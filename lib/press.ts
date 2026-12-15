// Single source of truth for the /story and /press pages, their JSON-LD, metadata, and llms.txt.
// Update facts/boilerplate here only — every surface imports from this file.
import { APP_STORE_URL } from "@/lib/links"

export const PRESS_EMAIL = "hello@makanofficial.com"

export const FOUNDER = {
  name: "Devon Makepeace",
  role: "Founder",
  // Verifiable bio only. Sources: Devon's grant applications (Oct 2026); based in London (Devon, 11 Nov 2026).
  bio: "Born in Jakarta and raised across Singapore and Bali, now based in London. He wrote most of Makan himself and is studying for an MSc in Bioscience Futures at Imperial College London.",
} as const

// Ewan approved his line on 11 Nov 2026 (relayed by Devon). Claim ledger: strategy/press-2026-11-11/VERIFICATION.md.
// Julian Buendia left the company; Devon and Ewan are the founders (Devon, 15 Dec 2026).
export const COFOUNDERS = [
  { name: "Ewan Makepeace", city: "Jakarta" },
] as const

// Facts a journalist can quote. Re-check version and platform at every release.
export const PRESS_FACTS = {
  iosMinimum: "15.1", // App Store minimumOsVersion (listing checked 9 Dec 2026)
  androidMinimum: "7.0", // Google Play "Requires Android 7.0 and up" (listing checked 9 Dec 2026)
  version: "2.0.0", // current App Store version (Google Play shows 2.0.0 too)
  versionDate: "2026-12-07", // its App Store release date (ISO): released by Devon on 7 Dec 2026
} as const

// Downloads on /press. `bytes` is asserted against the real file by components/press/press.test.mjs.
export const PRESS_ASSETS = [
  { id: "icon", file: "/press/makan-app-icon-1024.png", preview: "/press/makan-app-icon-256.png", format: "PNG", dimensions: "1024 × 1024", bytes: 833690 },
  { id: "wordmarkOrange", file: "/makan-logo-orange.svg", format: "SVG", bytes: 3873 },
  { id: "wordmarkWhite", file: "/makan-logo-white.svg", format: "SVG", bytes: 3873 },
  { id: "founderPhoto", file: "/press/devon-makepeace-founder.jpg", format: "JPG", dimensions: "738 × 738", bytes: 179569, credit: "Devon Makepeace" },
] as const

export const COMPANY = {
  legalName: "MAKAN APP LTD",
  registration: "16736412", // England & Wales (Companies House)
  // Company incorporation year. Confirm exact date with Devon if a fuller date is wanted.
  foundingYear: "2025",
  city: "London",
  country: "United Kingdom",
} as const

export const LAUNCH = {
  date: "2026-06-19", // ISO, App Store worldwide launch
  androidDate: "2026-12-06", // ISO, Google Play production release ("Released on 6 Dec 2026" on the listing)
  display: "19 June 2026",
  androidDisplay: "6 December 2026",
} as const

// Makan's own accounts. instagramIndonesia is the Bahasa account; linkedin is the company page
// (as given in the 5 Nov 2026 investor pack). All are used as schema.org sameAs links.
export const SOCIALS = {
  instagram: "https://www.instagram.com/makanappofficial/",
  instagramIndonesia: "https://www.instagram.com/makanappofficial.id/",
  x: "https://x.com/app_makan",
  tiktok: "https://www.tiktok.com/@makan.app",
  linkedin: "https://www.linkedin.com/company/makanofficial",
} as const

export const APP_STORE = APP_STORE_URL

// Evergreen — NO usage numbers baked in (those stay on-page via the live meal count).
export const BOILERPLATE_SHORT =
  "Makan is the app you open when you don't know what to order. It learns what you'd choose again from the meals you actually ate."

export const BOILERPLATE_LONG =
  "Makan is the app you open when you don't know what to order. Founded by Devon Makepeace and grown out of a shared story his scattered friends kept through the pandemic, it lets you save the meals you eat, then puts two of your own meals side by side and asks which you'd order first. At a menu, it starts with your own evidence, then the people you chose to trust. Makan launched worldwide on the Apple App Store in June 2026."

// Devon's own words (pre-approved by authorship).
export const QUOTES = [
  "The meal isn't a side note to the day. The day revolves around the meal.",
  "It was the one place we could all still sit at the same table.",
  "I'd accidentally built a photographic record of my whole life, one meal at a time.",
  "Your dinner isn't a four-point-something out of five. It's your number one of all time, and no one else gets a vote.",
] as const

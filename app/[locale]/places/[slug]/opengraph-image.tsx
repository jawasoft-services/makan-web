import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { ImageResponse } from "next/og"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import en from "@/messages/en.json"
import id from "@/messages/id.json"
import { createDecisionSocialImage } from "../../_social-image"
import { getEatStandings } from "@/lib/eat-standings"
import { getDirectoryPlace } from "@/lib/place-directory"
import { getPlacePhoto } from "@/lib/place-photo"
import { renderImage, withImageSlot } from "@/lib/image-slots"
import { mealPhotoSource } from "@/lib/photo-source"
import { getMaitredStateAt, MAITRED_PUBLIC_MAX_AGE_MS } from "@/lib/maitred"
import { sharedPick } from "@/lib/dish-display"
import { pickMealId } from "@/lib/pick-photo"

export const alt = "On Makan"
export const size = { width: 1200, height: 630 }
// WhatsApp draws a link's picture only when the file is small (its documentation says under 600 KB; reports say
// under 300 KB in practice). This card carries a meal photo, and as a PNG it was about 850 KB, so a restaurant link
// shared on WhatsApp showed no picture. It is sent as a JPEG instead (Devon, 3 Dec 2026, "Yes, fix it").
export const contentType = "image/jpeg"

/** The drawn card as a JPEG. Colour is kept at full resolution so the orange and the small text stay sharp. */
async function asJpeg(card: Response | Promise<Response>): Promise<Response> {
  const drawn = await card
  const png = Buffer.from(await drawn.arrayBuffer())
  const jpeg = await withImageSlot(async () => {
    const sharp = (await import("sharp")).default
    sharp.cache(false)
    return sharp(png).flatten({ background: "#FFF8EF" }).jpeg({ quality: 86, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer()
  })
  // every header the drawn card had (its cache lifetime among them), with the new type and no stale length
  const kept = [...drawn.headers].filter(([name]) => !["content-type", "content-length"].includes(name.toLowerCase()))
  return new Response(new Uint8Array(jpeg), { status: drawn.status, statusText: drawn.statusText, headers: { ...Object.fromEntries(kept), "Content-Type": "image/jpeg" } })
}

async function cardPhoto(src: string | undefined, width = 560, height = 630): Promise<string | null> {
  if (!src) return null
  try {
    const jpeg = await withImageSlot(async () => {
      let input: Buffer
      if (WEBSITE_FIXTURES) {
        if (!/^\/redesign\/[a-z0-9-]+\.(jpg|png|webp)$/.test(src)) return null
        input = await readFile(join(process.cwd(), "public", src.slice(1)))
      } else {
        const res = await fetch(src, { next: { revalidate: 86400 } })
        if (!res.ok) return null
        input = Buffer.from(await res.arrayBuffer())
      }
      const sharp = (await import("sharp")).default
      return sharp(input).rotate().resize(width, height, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer()
    })
    if (!jpeg) return null
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`
  } catch {
    return null
  }
}

/** The orange Makan mark, drawn as the logo (never typed). */
function MakanMark({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#FF9932"
        d="M87.5 105h72q10.12 1.37 14.5 8.5L255.5 265l3.5-1.5 75-141 9.5-13.5 8-4 .5 1.5q-4 5-2 16l9.5 15.5 8 5h3.5l-1 12.5q3 12 11.5 18.5 6.85 6.15 20 6l2-1 7 9 13 7H437v204.5q-1.48 8.52-7.5 12.5l-7 3h-60l-9.5-5-5-11.5v-167l-1.5-1.5L287 342.5l-9.5 13.5q-10.21 7.79-31 5-10.25-1.75-15.5-8.5L164.5 230l-.5 170.5-7.5 11.5-7 3h-60q-7.89-2.11-11.5-8.5l-3-8v-280l7.5-11.5 5-2Z"
      />
    </svg>
  )
}

/**
 * The Maitre d' pick card (RM20616): the crown left; the crown, the eyebrow, the dish and the venue right. Since D2 (19 Dec
 * 2026) it is drawn only when no public meal shows the pick, so it is always given no photo; fullBleedPickCard draws the rest.
 */
async function pickCard({ photo, pick, place, eyebrow }: { photo: string | null; pick: string; place: string; eyebrow: string }): Promise<Response> {
  const fontsDir = join(process.cwd(), "public", "fonts")
  const [bold, regular, fraunces, crownSvg] = await Promise.all([
    readFile(join(fontsDir, "PlusJakartaSans-Bold.ttf")),
    readFile(join(fontsDir, "PlusJakartaSans-Regular.ttf")),
    readFile(join(fontsDir, "Fraunces-SemiBold.ttf")),
    readFile(join(process.cwd(), "public", "redesign", "maitred-crown.svg")),
  ])
  const crown = `data:image/svg+xml;base64,${crownSvg.toString("base64")}`
  const font = (data: Buffer) => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  const dishSize = pick.length > 40 ? 50 : pick.length > 26 ? 60 : pick.length > 16 ? 72 : 84
  const placeSize = place.length > 34 ? 26 : 30
  return renderImage(() => new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#FFF8EF", fontFamily: "Plus Jakarta Sans" }}>
        {photo ? (
          <img src={photo} alt="" width={560} height={630} style={{ width: 560, height: 630, objectFit: "cover" }} />
        ) : (
          <div style={{ width: 560, height: 630, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "#FFE9D4" }}>
            <img src={crown} alt="" width={320} height={240} />
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 56px 56px 60px", width: 640 }}>
          <MakanMark size={72} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", fontSize: 28, fontWeight: 700, color: "#785739" }}>
              <img src={crown} alt="" width={52} height={39} style={{ marginRight: 14 }} />
              {eyebrow}
            </div>
            <div style={{ marginTop: 18, fontFamily: "Fraunces", fontSize: dishSize, fontWeight: 600, lineHeight: 1.05, letterSpacing: "-1px", color: "#2B1503" }}>{pick}</div>
            <div style={{ marginTop: 22, fontSize: placeSize, fontWeight: 700, lineHeight: 1.25, color: "#785739" }}>{place}</div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#FF9932" }}>makanofficial.com</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Plus Jakarta Sans", data: font(bold), weight: 700, style: "normal" },
        { name: "Plus Jakarta Sans", data: font(regular), weight: 400, style: "normal" },
        { name: "Fraunces", data: font(fraunces), weight: 600, style: "normal" },
      ],
    },
  ))
}

/**
 * RM20616 D2 (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"; board output/crown-x-share-boards-20261219/boards/x_round2.png):
 * the pick card when a public meal shows the pick (lib/pick-photo.ts). The photo fills the card; a dark foot carries the
 * crown and "What to order here" on a cream pill, the dish in Fraunces and the venue with makanofficial.com. The text
 * stops 104 px above the bottom edge, clear of the domain label X draws in the lower left. The words are the card's
 * existing ones; nothing new is said. With no such photo, pickCard above keeps its crown side.
 */
async function fullBleedPickCard({ photo, pick, place, eyebrow }: { photo: string; pick: string; place: string; eyebrow: string }): Promise<Response> {
  const fontsDir = join(process.cwd(), "public", "fonts")
  const [bold, fraunces, crownSvg] = await Promise.all([
    readFile(join(fontsDir, "PlusJakartaSans-Bold.ttf")),
    readFile(join(fontsDir, "Fraunces-SemiBold.ttf")),
    readFile(join(process.cwd(), "public", "redesign", "maitred-crown.svg")),
  ])
  const crown = `data:image/svg+xml;base64,${crownSvg.toString("base64")}`
  const font = (data: Buffer) => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  const dishSize = pick.length > 60 ? 48 : pick.length > 40 ? 54 : pick.length > 24 ? 64 : 76
  return renderImage(() => new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: "#2B1503", fontFamily: "Plus Jakarta Sans" }}>
        <img src={photo} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, objectFit: "cover" }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(20,12,4,0) 28%, rgba(20,12,4,0.86) 72%)" }} />
        <div style={{ position: "absolute", left: 44, top: 40, display: "flex", padding: 14, borderRadius: 18, backgroundColor: "#FFF8EF" }}>
          <MakanMark size={48} />
        </div>
        <div style={{ position: "absolute", left: 56, right: 56, bottom: 104, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={{ display: "flex", alignItems: "center", padding: "10px 24px 10px 16px", borderRadius: 40, backgroundColor: "#FFF8EF", fontSize: 26, fontWeight: 700, color: "#785739" }}>
            <img src={crown} alt="" width={44} height={33} style={{ marginRight: 12 }} />
            {eyebrow}
          </div>
          <div style={{ marginTop: 16, maxWidth: 1000, fontFamily: "Fraunces", fontSize: dishSize, fontWeight: 600, lineHeight: 1.1, letterSpacing: "-1px", color: "#FFFFFF" }}>{pick}</div>
          <div style={{ display: "flex", marginTop: 14, fontSize: 28, fontWeight: 700, color: "#FFE7CF" }}>
            {place}<span style={{ margin: "0 12px" }}>·</span><span style={{ color: "#FFB46B" }}>makanofficial.com</span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Plus Jakarta Sans", data: font(bold), weight: 700, style: "normal" },
        { name: "Fraunces", data: font(fraunces), weight: 600, style: "normal" },
      ],
    },
  ))
}

/**
 * One line of the card, from its message and its values. The card is drawn outside next-intl, so the line is
 * filled here. A message may be a plain sentence with {name} slots, or a plural rule
 * ("{count, plural, one {# meal saved on Makan} other {# meals saved on Makan}}"): the form for the number is
 * chosen by the language's own plural rules and # is the number. Until 3 Dec 2026 only {name} slots were filled,
 * so an English card for a restaurant with no rank and no matchups printed the rule itself.
 */
function fillLine(message: string, values: Record<string, string | number>, locale: string): string {
  const language = locale === "id" ? "id" : "en"
  return message
    .replace(/\{(\w+), plural,((?:\s*(?:=\d+|\w+) \{[^{}]*\})+)\s*\}/g, (_, name: string, forms: string) => {
      const count = Number(values[name])
      const form = (key: string) => new RegExp(`(?:^|\\s)${key.replace("=", "\\=")} \\{([^{}]*)\\}`).exec(forms)?.[1]
      const chosen = form(`=${count}`) ?? form(new Intl.PluralRules(language).select(count)) ?? form("other") ?? ""
      return chosen.replace(/#/g, new Intl.NumberFormat(language === "id" ? "id-ID" : "en-GB").format(count))
    })
    .replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""))
}

// The card an owner posts: a real meal photo from the place on the left,
// the name and the rank line on the right. Falls back to the text card
// when there is no photo.
//
// RM20616 Q2 (Devon, 19 Dec 2026, "Every venue link"): when the seat is held and its Maitre d' has published a usual,
// the right side is the pick instead: the crown and "What to order here" (the share page's own eyebrow), the dish large
// in Fraunces (all-caps names drawn in title case, Q3), then the venue. No person is named. The same public snapshot the
// page reads (lib/maitred.ts), so the preview never shows a pick the page does not. Since D2 (19 Dec 2026) its photo is a
// public meal photo of the pick itself, drawn full bleed; with none, the crown fills the left side. Any other state keeps
// the card above.
export default async function Image({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params
  const t = (locale === "id" ? id : en).Places
  const place = await getDirectoryPlace(slug)
  if (!place) return asJpeg(createDecisionSocialImage("Makan", t.somewhere, 108, { logo: true }))
  const standings = await getEatStandings()
  const row = standings.all.find((r) => r.placeId === place.placeId) ?? null
  const city = place.where ? standings.cities.find((c) => c.city === place.where?.city) : undefined
  const fill = (s: string, v: Record<string, string | number>) => fillLine(s, v, locale)
  const line =
    row && row.cityRank !== null && city
      ? fill(t.rankCity, { rank: row.cityRank, city: city.city })
      : row && row.rank !== null
        ? fill(t.rankGlobal, { rank: row.rank })
        : row && row.matchups > 0
          ? fill(t.cardUnranked, { matchups: row.matchups })
          : fill(t.cardMeals, { count: place.publicMealCount ?? place.meals.length })
  const eats = row && row.rank !== null ? ` · ${row.eats} ${t.eats}` : ""
  const where = place.where && !(row && row.cityRank !== null && city) ? ` · ${place.where.city}` : ""
  // RM20616 D2 (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"): the pick card never carries the venue's own photo
  // (Google's room, or the newest meal, which may be another dish). It shows a public meal photo of the pick itself, full
  // bleed (lib/pick-photo.ts); with none, the crown side. So the pick is read first, and a venue with a pick fetches no
  // Google photo and no newest-meal file for its card.
  const maitred = await getMaitredStateAt(place.placeId).catch(() => ({ status: "unavailable" as const }))
  const pick = sharedPick(maitred)
  if (pick && maitred.status === "held") {
    const pickMeal = await pickMealId(place, maitred.venue.notes.always)
    const found = pickMeal ? await mealPhotoSource(pickMeal).catch(() => null) : null
    const pickPhoto = found ? await cardPhoto("local" in found ? found.local : found.remote, 1200, 630) : null
    const eyebrow = (locale === "id" ? id : en).SharePages.whatToOrder
    const card = await asJpeg(pickPhoto
      ? fullBleedPickCard({ photo: pickPhoto, pick, place: place.name, eyebrow })
      : pickCard({ photo: null, pick, place: place.name, eyebrow }))
    // The drawn card says "immutable" for a year; a pick changes when the Maitre d' edits or withdraws it, so the pick card
    // lives no longer than the snapshot it was drawn from (MAITRED_PUBLIC_MAX_AGE_MS), in browsers and at the CDN.
    const seconds = Math.max(60, Math.floor(MAITRED_PUBLIC_MAX_AGE_MS / 1000))
    card.headers.set("Cache-Control", `public, max-age=${seconds}, s-maxage=${seconds}, no-transform`)
    return card
  }
  // Meal photos are WebP, which the card renderer cannot decode: fetch and
  // transcode to a JPEG data URI, cropped to the card's left half. Any
  // failure falls back to the text card rather than a blank one.
  // The page calls getPlacePhoto too. With the Firestore cache in front of
  // Google (lib/place-photo.ts) this second call is a document read, not a
  // Places call; it is deliberate, so the card carries the same photo. Do
  // not remove it to "save" a call.
  const google = await getPlacePhoto(place.placeId)
  // The newest meal's file is found on the server, by its id (lib/photo-source.ts): the page data carries no address.
  const mealFile = async () => {
    const found = place.meals[0] ? await mealPhotoSource(place.meals[0].id).catch(() => null) : null
    return found ? ("local" in found ? found.local : found.remote) : undefined
  }
  const photo = (await cardPhoto(google?.uri)) ?? (await cardPhoto(await mealFile()))
  if (!photo) {
    const sizeFor = place.name.length > 24 ? 64 : place.name.length > 14 ? 84 : 108
    return asJpeg(createDecisionSocialImage(place.name, `${line}${eats}${where}`, sizeFor))
  }
  const fontsDir = join(process.cwd(), "public", "fonts")
  const [bold, regular] = await Promise.all([readFile(join(fontsDir, "PlusJakartaSans-Bold.ttf")), readFile(join(fontsDir, "PlusJakartaSans-Regular.ttf"))])
  const nameSize = place.name.length > 28 ? 44 : place.name.length > 18 ? 56 : 68
  return asJpeg(renderImage(() => new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#FFF8EF", fontFamily: "Plus Jakarta Sans" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="" width={560} height={630} style={{ width: 560, height: 630, objectFit: "cover" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 56px 56px 60px", width: 640 }}>
          <svg viewBox="0 0 512 512" width="72" height="72" xmlns="http://www.w3.org/2000/svg">
            <path
              fill="#FF9932"
              d="M87.5 105h72q10.12 1.37 14.5 8.5L255.5 265l3.5-1.5 75-141 9.5-13.5 8-4 .5 1.5q-4 5-2 16l9.5 15.5 8 5h3.5l-1 12.5q3 12 11.5 18.5 6.85 6.15 20 6l2-1 7 9 13 7H437v204.5q-1.48 8.52-7.5 12.5l-7 3h-60l-9.5-5-5-11.5v-167l-1.5-1.5L287 342.5l-9.5 13.5q-10.21 7.79-31 5-10.25-1.75-15.5-8.5L164.5 230l-.5 170.5-7.5 11.5-7 3h-60q-7.89-2.11-11.5-8.5l-3-8v-280l7.5-11.5 5-2Z"
            />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: nameSize, fontWeight: 700, lineHeight: 1.05, letterSpacing: "-1.5px", color: "#2B1503" }}>{place.name}</div>
            <div style={{ marginTop: 22, fontSize: 30, fontWeight: 400, lineHeight: 1.3, color: "#785739" }}>{`${line}${eats}${where}`}</div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#FF9932" }}>makanofficial.com</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Plus Jakarta Sans", data: bold.buffer.slice(bold.byteOffset, bold.byteOffset + bold.byteLength) as ArrayBuffer, weight: 700, style: "normal" },
        { name: "Plus Jakarta Sans", data: regular.buffer.slice(regular.byteOffset, regular.byteOffset + regular.byteLength) as ArrayBuffer, weight: 400, style: "normal" },
      ],
    },
  )))
}

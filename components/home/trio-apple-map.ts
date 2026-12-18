/**
 * The middle feature phone on a computer, on real Apple Maps (Devon, 16 Dec 2026: "B via mapkit key, but with all
 * our meals shown on the map accurately linked to their respective venues"). The app's Discover screen as the iPhone
 * app draws it (expo-maps AppleMaps: standard map, Apple's points of interest hidden, each place as the app's resting
 * meal-photo pin with its name under it, or the plain Makan pin when it has no photo), zooming out from London's
 * busiest named venue to the world. One pin per venue with public meals (/api/meal-map, lib/meal-map-data.ts has
 * the position rules): London venues at their OpenStreetMap position with the venue's name, the rest unnamed at a
 * random spot in their area, so OpenStreetMap's credit sits beside Apple's.
 *
 * The map is laid out at the app's 428 x 932 pt screen and scaled to the phone, so pins, labels and Apple's own
 * attribution keep the app's proportions. Apple's logo and legal link stay visible above the tab bar (MapKit JS
 * terms). Nothing here is interactive. If MapKit JS, the token or the pins are missing, startAppleMap rejects and the
 * caller keeps the drawn map (trio-map.ts).
 */
import { HERO_LAYERS as L } from './hero-layers'
import type { TrioMapHandle } from './trio-map'

type Lang = 'en' | 'id'
type Venue = [number, number, number, string, string]

// The phone screen: Studio's 878 pt app screen under a 62 px status bar at 468 px wide (as the clips and trio-map.ts).
const SW = 428, SH = 932, TOP = 62 * 428 / 468
const NAV_TOP = TOP + L['en-nav'].y // Apple's logo sits above the tab bar
// Seconds: zoom out from the city to the world, then a short rest (Devon, 16 Dec 2026: "we need the middle phone to
// animate zooming out?": the old 0.6 s rest plus a slow start read as a still). The loop's own pause rests on the city.
const T = { hold: 0, end: 3.4 }
export const APPLE_MAP_END = 3.6
// Map widths in MapKit map units (the whole world is 1 across): a few streets around the venue, then most of the world.
// One visible rectangle per frame, eased on a log scale, so the zoom runs at an even pace; separate centre and
// distance calls drew twice a frame and stuttered.
const NEAR_W = 0.0006, WORLD_W = 0.46
const LABEL_BELOW_W = 0.004 // names show only while the map is a city or closer, as the app's do
const MAP_H = TOP + L['en-nav'].y - 6 // the map's visible height above the tab bar, in points
const PIN = 50 // expo-maps' Apple frame for a Makan pin, in points; the image's tip is at 61.5/64 of its height
// The app's resting meal-photo pin (munchies-rn utils/mealPhotoPin.ts, MealPhotoPinStudio): a 64-unit canvas drawn
// at 72 pt, a 52-unit disc scaled by 0.79 about the tip at 62, a 3-unit white ring, a 12 x 9 unit white tip, and the
// tip's hairline edge in place of a shadow.
const PHOTO = { pt: 72, u: 72 / 64, tip: 62, d: 52 * 0.79, top: 62 - (62 - 28 + 26) * 0.79, ring: 3, tipW: 12 * 0.79, tipH: 9 * 0.79 }
const EDGE = 'rgba(0,0,0,0.18)'

const SDK = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.core.js'

/* eslint-disable @typescript-eslint/no-explicit-any -- MapKit JS ships no types; only this file touches it */
let sdk: Promise<any> | undefined
function loadMapKit(token: string, lang: Lang): Promise<any> {
  sdk ??= new Promise((resolve, reject) => {
    const w = window as any
    if (w.mapkit?.loadedLibraries?.length) return resolve(w.mapkit)
    const cb = '__makanMapKit'
    w[cb] = () => {
      try {
        w.mapkit.init({ authorizationCallback: (done: (t: string) => void) => done(token), language: lang })
        resolve(w.mapkit)
      } catch (e) { reject(e) }
    }
    const s = document.createElement('script')
    s.src = SDK
    s.crossOrigin = 'anonymous'
    s.async = true
    s.dataset.callback = cb
    s.dataset.libraries = 'map,annotations'
    s.onerror = () => reject(new Error('MapKit JS did not load.'))
    document.head.appendChild(s)
  })
  return sdk
}

// Smoothstep: no jolt at either end, but it leaves the city sooner than smootherstep, so the zoom shows at once.
const smooth = (u: number) => u * u * (3 - 2 * u)
const prog = (t: number) => Math.min(1, Math.max(0, (t - T.hold) / (T.end - T.hold)))

function overlay(host: HTMLElement, key: string) {
  const { src, x, y, w, h } = L[key as keyof typeof L]
  const img = document.createElement('img')
  img.src = src; img.alt = ''; img.decoding = 'async'
  Object.assign(img.style, { position: 'absolute', left: `${x}px`, top: `${y + TOP}px`, width: `${w}px`, height: `${h}px`, pointerEvents: 'none', zIndex: '2' })
  host.appendChild(img)
}

function label(name: string) {
  const el = document.createElement('span')
  el.textContent = name.length > 12 ? `${name.slice(0, 11)}…` : name
  el.style.cssText = 'position:absolute;top:100%;left:50%;transform:translateX(-50%);white-space:nowrap;'
    + 'font:600 11px/1.2 -apple-system,system-ui,sans-serif;color:#1c1a17;text-shadow:0 0 2px #fff,0 0 2px #fff,0 0 3px #fff'
  return el
}

function plainPin(name: string, onLabel: (el: HTMLElement) => void) {
  const el = document.createElement('div')
  el.className = 'makan-pin'
  el.style.cssText = `width:${PIN}px;height:${PIN}px;position:relative`
  const img = document.createElement('img')
  img.src = '/home/trio/pin.png'; img.alt = ''; img.width = PIN; img.height = PIN
  img.style.cssText = 'display:block;width:100%;height:100%'
  el.append(img)
  if (name) { const l = label(name); onLabel(l); el.append(l) }
  return el
}

/** Every pin's photo at low resolution on one image (/api/meal-map/sheet, lib/meal-map-sheet.ts). */
type Sheet = { src: string; cols: number; tile: number }
/** Photo `i` of the sheet as the background of a circle `d` px across. */
const tileCss = (sheet: Sheet, i: number, d: number) => `background-image:url(${sheet.src});background-size:${sheet.cols * d}px auto;`
  + `background-position:${-(i % sheet.cols) * d}px ${-Math.floor(i / sheet.cols) * d}px;`

function photoPin(name: string, meal: string, onLabel: (el: HTMLElement) => void, sheet: Sheet | null, slot: number, sharp: boolean) {
  const { u } = PHOTO
  const el = document.createElement('div')
  el.className = 'makan-pin'
  el.style.cssText = `width:${PHOTO.pt}px;height:${PHOTO.pt}px;position:relative`
  const tip = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  tip.setAttribute('width', String(PHOTO.pt)); tip.setAttribute('height', String(PHOTO.pt))
  tip.setAttribute('viewBox', '0 0 64 64')
  tip.style.cssText = 'position:absolute;inset:0'
  tip.innerHTML = `<path d="M${32 - PHOTO.tipW / 2} ${PHOTO.tip - PHOTO.tipH}L${32 + PHOTO.tipW / 2} ${PHOTO.tip - PHOTO.tipH}L32 ${PHOTO.tip}Z" fill="#fff" stroke="${EDGE}" stroke-width=".6" stroke-linejoin="round"/>`
  const disc = document.createElement('div')
  const d = PHOTO.d * u
  disc.style.cssText = `position:absolute;left:${(64 - PHOTO.d) / 2 * u}px;top:${PHOTO.top * u}px;width:${d}px;height:${d}px;`
    + `box-sizing:border-box;border-radius:50%;background:#fff;padding:${PHOTO.ring * u}px;border:.5px solid ${EDGE}`
  // The low-resolution sheet fills every photo at once; on a computer the full photo then sharpens the pins on
  // screen (lazy: it loads only once its pin is on the phone's screen). Phones keep the sheet alone.
  const photo = document.createElement('div')
  const inner = d - 2 * PHOTO.ring * u - 1
  photo.style.cssText = `width:100%;height:100%;border-radius:50%;overflow:hidden;background-color:#efe9df;${sheet && slot >= 0 ? tileCss(sheet, slot, inner) : ''}`
  if (sharp || !sheet) {
    const img = document.createElement('img')
    img.loading = 'lazy'; img.decoding = 'async'; img.alt = ''
    img.src = `/api/photo/${encodeURIComponent(meal)}/96`
    img.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .2s ease-out'
    img.onload = () => { img.style.opacity = '1' }
    photo.append(img)
  }
  disc.append(photo)
  el.append(tip, disc)
  if (name) { const l = label(name); l.style.top = `${PHOTO.tip * u}px`; onLabel(l); el.append(l) }
  return el
}

/** Starts the Apple Maps scene in `host` (a box over the phone screen). Rejects when it cannot run. */
export async function startAppleMap(host: HTMLElement, lang: Lang, record = false): Promise<TrioMapHandle> {
  const token = process.env.NEXT_PUBLIC_MAPKIT_TOKEN
  if (!token) throw new Error('No MapKit token.')
  const res = await fetch('/api/meal-map')
  if (!res.ok) throw new Error('No pins.')
  const { venues, sheet } = (await res.json()) as { venues: Venue[]; sheet?: Sheet | null }
  if (!Array.isArray(venues) || !venues.length) throw new Error('No pins.')
  // The photo sheet downloads alongside MapKit; the map shows only once it is in (or after 8 s without it), so
  // every pin is filled from the first frame.
  const slots = new Map<string, number>()
  for (const v of venues) if (v[4] && !slots.has(v[4])) slots.set(v[4], slots.size)
  const sheetIn = sheet ? Promise.race([
    new Promise<void>((done) => { const i = new Image(); i.onload = i.onerror = () => done(); i.src = sheet.src }),
    new Promise<void>((done) => setTimeout(done, 8000)),
  ]) : Promise.resolve()
  const sharp = matchMedia('(min-width: 821px)').matches
  const mapkit = await loadMapKit(token, lang)

  // The app's screen at its own size, scaled to the phone.
  const stage = document.createElement('div')
  Object.assign(stage.style, { position: 'absolute', left: '0', top: '0', width: `${SW}px`, height: `${SH}px`, transformOrigin: '0 0' })
  const fit = () => { stage.style.transform = `scale(${host.clientWidth / SW})` }
  fit()
  const resize = new ResizeObserver(fit)
  resize.observe(host)
  const mapBox = document.createElement('div')
  Object.assign(mapBox.style, { position: 'absolute', inset: '0' })
  stage.appendChild(mapBox)
  overlay(stage, `${lang}-search`)
  overlay(stage, `${lang}-nav`)
  // OpenStreetMap's credit (ODbL) for the London positions, on Apple's own credit row just after its "Legal" link
  // (Devon, 16 Dec 2026: "Move it"). MapKit draws that row where the page cannot read it; measured on the phone at
  // 1440 and 390 px wide: its middle 23.5 pt above the tab bar's top, "Legal" ending 96 pt from the left.
  const osm = document.createElement('span')
  osm.textContent = '© OpenStreetMap contributors'
  Object.assign(osm.style, { position: 'absolute', left: '102px', top: `${NAV_TOP - 28}px`, zIndex: '2', pointerEvents: 'none',
    font: '400 9px/1 -apple-system,system-ui,sans-serif', color: '#1c1a17', textShadow: '0 0 2px #fff,0 0 2px #fff' })
  stage.appendChild(osm)
  host.appendChild(stage)

  const map = new mapkit.Map(mapBox, {
    colorScheme: mapkit.Map.ColorSchemes.Light,
    mapType: mapkit.Map.MapTypes.Standard,
    pointOfInterestFilter: mapkit.PointOfInterestFilter.excludingAllCategories,
    showsCompass: mapkit.FeatureVisibility.Hidden,
    showsScale: mapkit.FeatureVisibility.Hidden,
    showsZoomControl: false,
    showsMapTypeControl: false,
    showsUserLocationControl: false,
    isRotationEnabled: false,
    isScrollEnabled: false,
    isZoomEnabled: false,
    selectableMapFeatures: [],
    padding: new mapkit.Padding(0, 0, SH - NAV_TOP + 6, 0),
  })

  // Start on the named venue with the most public meals (London: the only exact positions). The world view centres
  // on the meals, each venue weighted by its count, so London and Bali or Jakarta both stay in sight.
  const named = venues.filter((v) => v[3])
  const busiest = (named.length ? named : venues).reduce((a, b) => (b[2] > a[2] ? b : a))
  const start = new mapkit.Coordinate(busiest[0], busiest[1])
  const meals = venues.reduce((a, v) => a + v[2], 0) || 1
  const mean = (i: 0 | 1) => venues.reduce((a, v) => a + v[i] * v[2], 0) / meals
  const world = new mapkit.Coordinate(Math.max(-50, Math.min(60, mean(0))), mean(1))
  // Names, as the app lays them out (munchies-rn utils/mapPinLayout, P1 27 Nov 2026): every pin stays drawn, and a
  // name shows only where it does not touch a busier place's name. Widths measured once, in the label's font.
  const measure = document.createElement('canvas').getContext('2d')
  if (measure) measure.font = '600 11px -apple-system,system-ui,sans-serif'
  type Named = { at: any; n: number; w: number; el?: HTMLElement }
  const names: Named[] = []
  // Busiest last, so it draws on top. No collisionMode: every venue stays a full pin, as the app's do.
  map.addAnnotations([...venues].sort((a, b) => a[2] - b[2]).map(([lat, lng, n, name, meal]) => {
    const at = new mapkit.Coordinate(lat, lng)
    const shown = name.length > 12 ? `${name.slice(0, 11)}…` : name
    const entry: Named | undefined = name ? { at, n, w: (measure?.measureText(shown).width ?? shown.length * 6) + 4 } : undefined
    if (entry) names.push(entry)
    const onLabel = (el: HTMLElement) => { if (entry) entry.el = el }
    return new mapkit.Annotation(at, () => (meal ? photoPin(name, meal, onLabel, sheet ?? null, slots.get(meal) ?? -1, sharp) : plainPin(name, onLabel)),
      { anchorOffset: new DOMPoint(0, meal ? (64 - PHOTO.tip) * PHOTO.u : PIN * (1 - 61.5 / 64)), enabled: false })
  }))
  names.sort((a, b) => b.n - a.n)
  const layoutNames = () => {
    const k = host.clientWidth / SW // page pixels per app point
    const kept: [number, number, number, number][] = []
    for (const entry of names) {
      if (!entry.el) continue
      const p = map.convertCoordinateToPointOnPage(entry.at)
      const box: [number, number, number, number] = [p.x - entry.w * k / 2, p.y, p.x + entry.w * k / 2, p.y + 14 * k]
      const fits = !kept.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])
      if (fits) kept.push(box)
      entry.el.style.visibility = fits ? '' : 'hidden'
    }
  }

  const p0 = start.toMapPoint(), p1 = world.toMapPoint()
  const dx = p1.x - p0.x > 0.5 ? p1.x - p0.x - 1 : p1.x - p0.x < -0.5 ? p1.x - p0.x + 1 : p1.x - p0.x
  let labels = true
  const seek = (t: number) => {
    const u = smooth(prog(t))
    const w = NEAR_W * (WORLD_W / NEAR_W) ** u, h = w * MAP_H / SW
    // The centre moves in step with the view's width, so the city stays on screen the whole way out: it is never
    // further from the centre than the start-to-world distance scaled to the current width. (u * u let the centre
    // run ahead of the zoom, and the phone showed empty land or blank tiles mid-zoom.)
    const f = (w - NEAR_W) / (WORLD_W - NEAR_W)
    const x = p0.x + dx * f, y = p0.y + (p1.y - p0.y) * f
    map.setVisibleMapRectAnimated(new mapkit.MapRect(x - w / 2, y - h / 2, w, h), false)
    const show = w < LABEL_BELOW_W
    if (show !== labels) { labels = show; stage.classList.toggle('makan-nolabels', !show) }
    if (show) layoutNames()
  }
  const style = document.createElement('style')
  style.textContent = '.makan-nolabels .makan-pin span{display:none}'
  stage.appendChild(style)
  // Warm Apple's tile cache along the whole path while the phone still shows its poster, so the first play is smooth:
  // from the world in to the city, so the city's own tiles load last and are drawn when the phone first shows it (out
  // to the world, the phone first showed a blank grid and was already zooming by the time London drew).
  if (!record) {
    for (let i = 10; i >= 0; i--) {
      seek(T.hold + (T.end - T.hold) * (i / 10))
      await new Promise((r) => setTimeout(r, 300))
    }
  }
  seek(0)
  await Promise.all([sheetIn, new Promise((r) => setTimeout(r, record ? 400 : 1200))])

  // Plays alternate: out to the world, then back in to the city, so a loop never cuts from one to the other.
  let raf = 0, out = true
  return {
    play(onEnd) {
      if (record) return
      cancelAnimationFrame(raf)
      const t0 = performance.now(), forward = out
      const tick = (now: number) => {
        const t = Math.min(APPLE_MAP_END, (now - t0) / 1000)
        seek(forward ? t : APPLE_MAP_END - t)
        if (t < APPLE_MAP_END) raf = requestAnimationFrame(tick)
        else { out = !forward; onEnd() } // rests where it ended until the next play
      }
      raf = requestAnimationFrame(tick)
    },
    seek,
    stop() { cancelAnimationFrame(raf); resize.disconnect(); map.destroy(); stage.remove() },
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

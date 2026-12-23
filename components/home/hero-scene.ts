/**
 * The home hero on desktop, in Three.js (Devon, 16 Dec 2026): the app's Discover map zooms to Kendal Street Kitchen,
 * a tap opens its page, and "What to order here" types in Devon Makepeace's own pick, Harissa prawns. Every layer is a
 * Makan Studio render of the app (hero-layers.ts), so the motion stays sharp at any size instead of a 468 px video.
 * The camera, pin culling and timings follow Studio's "Explore the map" and "Open a restaurant" programs. Then the
 * page scrolls, as in the app, to YOU and the menu and on to the recent meals (Devon, 16 Dec 2026: "show what someone on
 * the app would see when they open ksk", then "dont press the opening hours on the hero").
 *
 * Phones never load this: they play a video recorded from this same scene (HeroScene.tsx).
 */
import * as THREE from 'three'
import { HERO_LAYERS as L, HERO_PAGE, HERO_PINS as PINS } from './hero-layers'

type Key = keyof typeof L
type Lang = 'en' | 'id'
export type HeroHandle = { stop: () => void; seek: (t: number) => void }

const SW = 428, SH = 878
// The phone frame's notch covers 11-48 pt (SimpleHome .island) and Studio draws no status bar, so the map's search
// bar and filters sit below it, as the app keeps them under the status bar (Devon, 16 Dec 2026: "the notch clashes
// with the search bar").
const TOP = 44
export const HERO_LOOP = 12.6
const P0 = 0.3 // the map at rest: zoomed out far enough to show the neighbourhood, with KSK on screen
const T = { zoom: [0.4, 2.0], tap: 2.15, select: [2.2, 2.5], open: [2.9, 3.25], dish: [3.55, 4.05],
  scroll: [5.7, 7.0], scroll2: [8.7, 9.9], reset: [11.8, 12.2] } as const
// Each stop puts a heading just under the notch: YOU (with the menu below it), then RECENT MEALS.
const STOP = [HERO_PAGE.you - 64, HERO_PAGE.recent - 64]

// Studio's map camera: zoom p runs 0 to 1, a map point lands at off(p) + point * z(p).
const zoomOf = (p: number) => 0.85 + 0.63 * p
const offOf = (p: number) => { const z = zoomOf(p); return [164 - 439 * z - 158 * (1 - p), 349 - 542 * z - 56 * (1 - p)] }

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const prog = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a))
const smooth = (u: number) => u * u * (3 - 2 * u)
const out3 = (u: number) => 1 - (1 - u) ** 3
const outBack = (u: number) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2

/** `hold` keeps the page on "What to order here" instead of scrolling on; `onCard` hears when that card is on screen. */
export type HeroOptions = { hold?: boolean; onCard?: (on: boolean) => void }

export function startHeroScene(canvas: HTMLCanvasElement, lang: Lang, onReady: () => void, record = false, opts: HeroOptions = {}): HeroHandle {
  let cardOn = false
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' })
  renderer.setClearColor(0xffffff)
  renderer.localClippingEnabled = true
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(0, SW, 0, -SH, -10, 10)
  const loader = new THREE.TextureLoader()
  const aniso = renderer.capabilities.getMaxAnisotropy()
  const disposables: { dispose: () => void }[] = []
  const pageClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)
  let waiting = 0

  /** One layer as a textured quad; `at(x, y)` puts its top-left corner at screen point (x, y). */
  const quad = (key: Key, order: number, clip = false) => {
    const { src, w, h } = L[key]
    waiting++
    const map = loader.load(src, () => { if (--waiting === 0) ready() })
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = aniso
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false,
      clippingPlanes: clip ? [pageClip] : null })
    const geometry = new THREE.PlaneGeometry(w, h)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.renderOrder = order
    scene.add(mesh)
    disposables.push(map, material, geometry)
    const at = (x: number, y: number, k = 1, a = 1) => {
      mesh.visible = a > 0.002
      material.opacity = a
      mesh.scale.set(k, k, 1)
      mesh.position.set(x + (w * k) / 2, -(y + (h * k) / 2), 0)
    }
    return { at, ...L[key] }
  }
  /** A pin or label: its own offset from the anchor, scaled about the anchor. */
  const marker = (key: Key, order: number) => {
    const q = quad(key, order)
    return (x: number, y: number, a: number, k = 1) => q.at(x + q.x * k, y + q.y * k, k, a)
  }

  const map = quad('map', 0)
  // Real venues on Makan (hero-layers.ts HERO_PINS), Kendal Street Kitchen first.
  // Nobody is Maître d' there, so its English pin has no crown (Devon, 23 Dec 2026); the Bahasa one follows its wording.
  const ksk = lang === 'en' ? 'en-pin-0' : 'pin-0'
  const pins = PINS.map(([i]) => ({
    pin: marker(i === 0 ? ksk : `pin-${i}` as Key, 2), label: marker(`label-${i}` as Key, 1), on: i === 0 ? marker(`${ksk}-on`, 3) : null, labelWidth: L[`label-${i}` as Key].w,
    a: 0, la: 0,
  }))
  const search = quad(`${lang}-search`, 10), searchOn = quad(`${lang}-search-on`, 10)
  const locate = quad(`${lang}-locate`, 10)
  const tray = quad(`${lang}-tray`, 11), peek = quad(`${lang}-peek`, 12)
  const photos = quad('photos', 20, true), sheet = quad(`${lang}-sheet`, 21, true), dish = quad(`${lang}-dish`, 22, true)
  const nav = quad(`${lang}-nav`, 50)

  // The tap: Studio's orange halo, white ring and dot on the KSK pin's photo.
  const tapGroup = new THREE.Group(); tapGroup.position.set(164, -319, 0); scene.add(tapGroup)
  const tapParts = [
    [new THREE.CircleGeometry(1, 40), 0xff9932, 0.25],
    [new THREE.RingGeometry(0.91, 1, 40), 0xffffff, 1],
    [new THREE.CircleGeometry(5, 24), 0xff9932, 1],
  ] as const
  const tapMeshes = tapParts.map(([geometry, color, opacity], i) => {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })
    const mesh = new THREE.Mesh(geometry, material); mesh.renderOrder = 40 + i; tapGroup.add(mesh); disposables.push(geometry, material) // over the map and the page
    return { mesh, material, base: opacity }
  })

  let last = 0
  /** Draws the scene at time t (seconds into the loop). dt eases pins in and out as the zoom culls them, as Studio does. */
  function frame(t: number, dt: number) {
    const resetting = t >= T.reset[0]
    const tm = resetting ? 0 : t // under the page the map jumps back to rest, so the loop restarts unseen
    const p = P0 + (1 - P0) * smooth(prog(tm, T.zoom))
    const z = zoomOf(p), [ox, oy] = offOf(p)
    map.at(ox + map.x * z, oy + map.y * z, z)

    const sel = outBack(prog(tm, T.select)), rise = smooth(prog(tm, T.select))
    const used: number[][] = [], labels: number[][] = [], fade = Math.min(1, dt * 14)
    const spots = PINS.map(([, mx, my]) => [ox + mx * z, oy + my * z])
    const shown = spots.map(([x, y]) => {
      // The whole photo below the filters (they end at 146 pt, moved down by TOP), and none within 46 pt of a kept pin.
      const keep = !(x < -24 || x > 452 || y < 146 + TOP || y > 695) && !used.some(([a, b]) => Math.hypot(x - a, y - b) < 46)
      if (keep) used.push([x, y])
      return keep
    })
    const crosses = (i: number, j: number) => Math.abs(spots[i][0] - spots[j][0]) < 99 && Math.abs(spots[i][1] - spots[j][1]) < 29
    // Studio's label rule, in pin order so Kendal Street Kitchen's name wins, plus one: no name runs under another
    // pin's photo (this map has more pins than Studio's sample).
    const want = spots.map(([x, y], i) => {
      const half = pins[i].labelWidth / 2 + 26
      const ok = shown[i] && x > 43 && x < 386 && y > 125 + TOP && y < 538
        && !labels.some(([a, b]) => Math.abs(x - a) < 99 && Math.abs(y - b) < 29)
        && !used.some(([a, b]) => (a !== x || b !== y) && Math.abs(x - a) < half && y + 18 > b - 58 && y + 4 < b + 2)
      if (ok) labels.push([x, y])
      return ok
    })
    pins.forEach((m, i) => {
      const [x, y] = spots[i]
      // A name waits while one it would cross is still fading out, so two never show on top of each other.
      const named = want[i] && !pins.some((o, j) => j !== i && !want[j] && o.la > 0.02 && crosses(i, j))
      m.a += ((shown[i] ? 1 : 0) - m.a) * (dt ? fade : 1); m.la += ((named ? 1 : 0) - m.la) * (dt ? fade : 1)
      const on = m.on ? clamp(sel) : 0
      m.pin(x, y, m.a * (1 - on))
      m.on?.(x, y, m.a * on, 0.88 + 0.12 * sel)
      m.label(x, y + 14, m.la)
    })

    const u = clamp((tm - T.tap + 0.1) / 0.44), tapOn = tm >= T.tap - 0.1 && tm <= T.tap + 0.34
    tapGroup.visible = tapOn
    if (tapOn) tapMeshes.forEach(({ mesh, material, base }, i) => {
      material.opacity = base * (1 - smooth(u))
      if (i < 2) mesh.scale.setScalar(11 + 13 * u)
    })

    search.at(search.x, search.y + TOP, 1, 1 - rise); searchOn.at(searchOn.x, searchOn.y + TOP, 1, rise)
    locate.at(locate.x, locate.y + 96 * rise)
    tray.at(tray.x, tray.y + 320 * rise, 1, rise < 1 ? 1 : 0)
    peek.at(peek.x, peek.y + 220 * (1 - rise), 1, rise > 0 ? 1 : 0)

    // The page rises out of the place sheet: it moves up 498 pt while its visible top runs from 658 pt to the top.
    const v = out3(prog(t, T.open)), lift = 498 * (1 - v), gone = 1 - smooth(prog(t, T.reset))
    pageClip.constant = -658 * (1 - v)
    const page = v > 0 ? gone : 0
    const s1 = smooth(prog(t, T.scroll)), s2 = smooth(prog(t, T.scroll2))
    const scroll = opts.hold ? 0 : resetting ? STOP[1] : STOP[0] * s1 + (STOP[1] - STOP[0]) * s2
    photos.at(photos.x, photos.y + lift - scroll, 1, page)
    sheet.at(sheet.x, sheet.y + lift - scroll, 1, page)
    const d = out3(prog(t, T.dish))
    dish.at(dish.x, dish.y + lift - scroll + 8 * (1 - d), 1, page * d)
    const on = page * d > 0.5 && scroll < 1
    if (on !== cardOn) { cardOn = on; opts.onCard?.(on) }
    nav.at(nav.x, nav.y)
    renderer.render(scene, camera)
  }

  const size = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
  }
  const resize = new ResizeObserver(() => { size(); if (record || !running) frame(clock, 0) })
  let raf = 0, running = false, onScreen = false, clock = 0, start = 0
  const loop = (now: number) => {
    if (!start) start = now - clock * 1000
    const t = ((now - start) / 1000) % HERO_LOOP
    frame(t, last ? Math.min(0.1, (now - last) / 1000) : 0)
    clock = t; last = now
    raf = requestAnimationFrame(loop)
  }
  const sync = () => {
    const go = onScreen && !document.hidden && waiting === 0 && !record
    if (go === running) return
    running = go
    if (go) { start = 0; last = 0; raf = requestAnimationFrame(loop) } else cancelAnimationFrame(raf)
  }
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync() })
  function ready() { size(); frame(record ? 0 : clock, 0); onReady(); sync() }
  resize.observe(canvas); io.observe(canvas)
  document.addEventListener('visibilitychange', sync)

  return {
    seek: (t: number) => { frame(t, t > clock ? t - clock : 0); clock = t },
    stop: () => {
      cancelAnimationFrame(raf); io.disconnect(); resize.disconnect(); document.removeEventListener('visibilitychange', sync)
      disposables.forEach((d) => d.dispose()); renderer.dispose()
    },
  }
}

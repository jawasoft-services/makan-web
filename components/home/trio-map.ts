/**
 * The middle feature phone on desktop, in Three.js (Devon, 16 Dec 2026: "zoom out on the map, show how widely
 * available makan is"). The app's Discover screen starts on Britain and zooms out to the world, with a pin for every
 * place that has a verified Eat or Yeet matchup (public/home/trio/world.json, packed by
 * analysis/website-positioning-20261215/trio/world.py from lib/data/place-cities.json and Natural Earth's public-domain
 * 1:110m land). Pins pop in as the map reaches them. It plays once when the home page's phone row starts it, then rests
 * on the world. Phones get the video recorded from this scene (?trioRecord).
 *
 * Map space is Web Mercator in degrees, like the app's map (x = longitude, y = Mercator latitude). The search bar and
 * tab bar are the hero's own app layers (hero-layers.ts), drawn over the map in screen points.
 */
import * as THREE from 'three'
import { HERO_LAYERS as L } from './hero-layers'

type Lang = 'en' | 'id'
export type TrioMapHandle = { play: (onEnd: () => void) => void; seek: (t: number) => void; stop: () => void }

// A full iPhone screen: Studio's 878 pt app screen under a status bar of 62 px at 468 px wide (as the clips).
const SW = 428, SH = 932, TOP = 62 * 428 / 468
const MID = TOP + 878 / 2 // the map's centre on screen
export const TRIO_MAP_END = 4.6
const T = { zoom: [0.5, 4.1] as const }
const LAND = 0xf4f4f0, WATER = 0x93d7f4, PIN = 0xff9932 // the app map's land and water; Makan Orange

const merc = (lat: number) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
// Start: Britain, 13 degrees across. End: every place, from Vancouver to Melbourne, with a margin.
const FROM = { x: -2.6, y: merc(54), k: SW / 13 }
const TO = { x: 11, y: merc(18), k: SW / 292 }

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const prog = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a))
const smooth = (u: number) => u * u * (3 - 2 * u)
const outBack = (u: number) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2

/** The map camera at time t: centre (x, y) in map degrees and scale k in points per degree. */
function view(t: number) {
  const u = smooth(prog(t, T.zoom))
  const k = FROM.k * (TO.k / FROM.k) ** u
  // The centre moves with the view's width, so Britain stays in sight while the zoom is still close.
  const w = (1 / k - 1 / FROM.k) / (1 / TO.k - 1 / FROM.k)
  return { x: FROM.x + (TO.x - FROM.x) * w, y: FROM.y + (TO.y - FROM.y) * w, k }
}
const toScreen = (v: ReturnType<typeof view>, x: number, y: number) => [SW / 2 + (x - v.x) * v.k, MID - (y - v.y) * v.k]

export function startTrioMap(canvas: HTMLCanvasElement, lang: Lang, onReady: () => void, record = false): TrioMapHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.setClearColor(WATER)
  renderer.autoClear = false
  const mapScene = new THREE.Scene(), screen = new THREE.Scene()
  const mapCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10)
  const screenCamera = new THREE.OrthographicCamera(0, SW, 0, -SH, -10, 10)
  const disposables: { dispose: () => void }[] = []
  let waiting = 3, gone = false

  // The app's search bar and tab bar, from the hero's layers, below the status bar.
  const loader = new THREE.TextureLoader()
  const chrome = (key: 'en-search' | 'id-search' | 'en-nav' | 'id-nav') => {
    const { src, x, y, w, h } = L[key]
    const map = loader.load(src, () => { if (--waiting === 0) ready() })
    map.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false })
    const geometry = new THREE.PlaneGeometry(w, h)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x + w / 2, -(y + TOP + h / 2), 0); mesh.renderOrder = 10
    screen.add(mesh); disposables.push(map, material, geometry)
  }
  chrome(`${lang}-search`); chrome(`${lang}-nav`)

  // Pins: an orange dot in a white ring, the same size on screen at every zoom. Each pops in when the map first
  // shows it, worked out ahead so a recording and the live page match.
  let pins = new Float32Array(0), born = new Float32Array(0)
  const ring = new THREE.InstancedMesh(new THREE.CircleGeometry(6, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }), 1024)
  const dot = new THREE.InstancedMesh(new THREE.CircleGeometry(4.4, 20), new THREE.MeshBasicMaterial({ color: PIN }), 1024)
  ring.renderOrder = 4; dot.renderOrder = 5; ring.count = dot.count = 0
  ring.frustumCulled = dot.frustumCulled = false // their bounds sit at the origin; the pins are all over the screen
  screen.add(ring, dot); disposables.push(ring.geometry, ring.material as THREE.Material, dot.geometry, dot.material as THREE.Material)

  fetch('/home/trio/world.json').then((r) => r.json()).then((world: { land: number[][][]; pins: number[] }) => {
    if (gone) return
    const shapes = world.land.map(([outer, ...holes]) => {
      const pts = (r: number[]) => { const p: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) p.push(new THREE.Vector2(r[i], r[i + 1])); return p }
      const shape = new THREE.Shape(pts(outer))
      shape.holes = holes.map((h) => new THREE.Path(pts(h)))
      return shape
    })
    const geometry = new THREE.ShapeGeometry(shapes, 1), material = new THREE.MeshBasicMaterial({ color: LAND })
    mapScene.add(new THREE.Mesh(geometry, material)); disposables.push(geometry, material)
    pins = Float32Array.from(world.pins)
    born = new Float32Array(pins.length / 2).fill(Infinity)
    for (let t = 0; t <= TRIO_MAP_END; t += 1 / 60) {
      const v = view(t)
      for (let i = 0; i < born.length; i++) {
        if (born[i] !== Infinity) continue
        const [x, y] = toScreen(v, pins[2 * i], pins[2 * i + 1])
        if (x > 4 && x < SW - 4 && y > TOP + 60 && y < SH - 90) born[i] = t
      }
    }
    ring.count = dot.count = born.length
    if (--waiting === 0) ready()
  }).catch(() => {})

  const m = new THREE.Matrix4()
  function frame(t: number) {
    const v = view(t)
    mapCamera.left = v.x - SW / 2 / v.k; mapCamera.right = v.x + SW / 2 / v.k
    mapCamera.top = v.y + MID / v.k; mapCamera.bottom = v.y - (SH - MID) / v.k
    mapCamera.updateProjectionMatrix()
    for (let i = 0; i < born.length; i++) {
      const [x, y] = toScreen(v, pins[2 * i], pins[2 * i + 1])
      // Pins already on screen at the start are there from the first frame; the rest pop in over 0.3 s.
      const k = born[i] === 0 ? 1 : Math.max(0, outBack(clamp((t - born[i]) / 0.3)))
      m.makeScale(k, k, 1).setPosition(x, -y, 0)
      ring.setMatrixAt(i, m); dot.setMatrixAt(i, m)
    }
    ring.instanceMatrix.needsUpdate = dot.instanceMatrix.needsUpdate = true
    renderer.clear()
    renderer.render(mapScene, mapCamera)
    renderer.render(screen, screenCamera)
  }

  const size = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  let raf = 0, clock = 0
  const resize = new ResizeObserver(() => { size(); frame(clock) })
  function ready() { size(); frame(0); onReady() }
  resize.observe(canvas)

  return {
    play: (onEnd) => {
      if (record) return
      cancelAnimationFrame(raf)
      let start = 0
      const loop = (now: number) => {
        if (!start) start = now
        clock = Math.min(TRIO_MAP_END, (now - start) / 1000)
        frame(clock)
        if (clock < TRIO_MAP_END) raf = requestAnimationFrame(loop)
        else onEnd()
      }
      raf = requestAnimationFrame(loop)
    },
    seek: (t) => { clock = t; frame(t) },
    stop: () => {
      gone = true
      cancelAnimationFrame(raf); resize.disconnect()
      disposables.forEach((d) => d.dispose()); renderer.dispose()
    },
  }
}

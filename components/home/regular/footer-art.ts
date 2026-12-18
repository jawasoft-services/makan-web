import {
  AmbientLight, CanvasTexture, DirectionalLight, DoubleSide, ExtrudeGeometry, Group, Mesh,
  MeshStandardMaterial, OrthographicCamera, PlaneGeometry, Scene, Shape, SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'

// One set of meshes for the exported phone artwork and the live desktop line.
// The existing SVGs supply the app artwork, flag patterns and platform marks.
const tilts: Record<string, number[]> = {
  app: [.12, -.32, -.12], crown: [.14, .28, .14],
  'flag-id': [.14, -.24, -.08], 'flag-uk': [.08, .21, .08],
  apple: [.09, -.32, .09], play: [.1, .31, -.06], insta: [.16, -.33, -.11],
}

async function artwork(el: HTMLElement) {
  const raster = el.querySelector('img')
  if (raster) {
    await raster.decode()
    return raster
  }
  const svg = el.querySelector('svg')!.cloneNode(true) as SVGSVGElement
  const {width, height} = svg.viewBox.baseVal
  svg.setAttribute('width', '512')
  svg.setAttribute('height', String(Math.round(512 * height / width)))
  const image = new Image()
  image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await image.decode()
  return image
}

function enamel(el: HTMLElement, image: HTMLImageElement) {
  const name = el.dataset.g!
  const group = new Group()
  const svg = new SVGLoader()
  const disposables: {dispose(): void}[] = []
  function keep<T extends {dispose(): void}>(thing: T) {
    disposables.push(thing)
    return thing
  }
  function finish(color: number, map: CanvasTexture | null = null) {
    return keep(new MeshStandardMaterial({ color, map, roughness: .42, metalness: .035, side: DoubleSide }))
  }
  function print(aspect: number) {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = Math.round(512 / aspect)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const tx = keep(new CanvasTexture(canvas))
    tx.colorSpace = SRGBColorSpace
    return tx
  }
  const shape = (path: string) => svg.parse('<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="' + path + '"/></svg>').paths[0].toShapes()
  function raised(form: Shape | Shape[], w: number, h: number, depth: number, bevel: number, front: number, side: number, textured = false) {
    const geo = keep(new ExtrudeGeometry(form, {depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12}))
    const uv = geo.attributes.uv, pos = geo.attributes.position
    // SVG has its origin in the top left. Turn both axes so the winding stays intact.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w, 1 - pos.getY(i) / h)
    geo.translate(-w / 2, -h / 2, -depth / 2)
    geo.scale(1 / h, -1 / h, -1 / h)
    const mesh = new Mesh(geo, [finish(front, textured ? print(w/h) : null), finish(side)])
    group.add(mesh)
    return mesh
  }
  let ripple: ((phase: number) => void) | undefined
  if (name.startsWith('flag-')) {
    const aspect = name === 'flag-id' ? 1.5 : 2
    const cloth = keep(new PlaneGeometry(aspect, 1, 44, 16))
    const vertices = cloth.attributes.position, uv = cloth.attributes.uv
    ripple = phase => {
      for (let i = 0; i < vertices.count; i++) {
        const u = uv.getX(i), v = uv.getY(i)
        const fold = 6.9*u - phase + .45*v
        vertices.setY(i, v - .5 + .082*Math.sin(fold)*(.45 + u*.55))
        vertices.setZ(i, (.08+.10*u)*Math.cos(fold))
      }
      vertices.needsUpdate = true
      cloth.computeVertexNormals()
    }
    group.add(new Mesh(cloth, finish(0xffffff, print(aspect))))
  } else if (name === 'app') {
    const tile = new Shape()
    tile.moveTo(22, 1).lineTo(78, 1).quadraticCurveTo(99, 1, 99, 22).lineTo(99, 78)
    tile.quadraticCurveTo(99, 99, 78, 99).lineTo(22, 99).quadraticCurveTo(1, 99, 1, 78)
    tile.lineTo(1, 22).quadraticCurveTo(1, 1, 22, 1)
    raised(tile, 100, 100, 17, 1.4, 0xffffff, 0xdb6724, true)
  } else if (name === 'crown') {
    // The cut, band and raised stone use the actual Maître d’ crown paths.
    raised(shape('M22 35L50 53L78 15L105 51L138 31L124 94Q81 112 35 96Z'),160,120,15,1.5,0xffffff,0xb9631a,true)
    raised(shape('M35 80Q79 94 128 77L124 96Q80 113 38 97Z'),160,120,6,1,0xec8b32,0xa9692e).position.z=.075
    raised(shape('M77 48L86 62L78 76L68 63Z'),160,120,6,1,0xfff1c8,0xa9692e).position.z=.08
    group.scale.setScalar(1.27)
  } else if (name === 'play') {
    raised(shape('M0 0L94 50L0 100Z'),94,100,13,1,0xffffff,0x0864ad,true)
  } else {
    const outline = shape(el.querySelector('path')!.getAttribute('d')!)
    if (name === 'apple') {
      raised(outline,24,24,3,.28,0x2b1503,0x70452a)
      group.scale.setScalar(1.17)
    } else {
      raised(outline,100,100,10,.65,0xffffff,0xad216b,true)
    }
  }
  const wrap = new Group()
  wrap.add(group)
  const pose = (t: number) => {
    const [pitch, yaw, roll] = tilts[name]
    const lift = Math.sin(t*Math.PI)
    group.rotation.set(pitch - lift*.18, yaw + (ripple ? lift*.3 : t*Math.PI*2), roll + lift*.09)
    ripple?.(t*Math.PI*2)
  }
  pose(0)
  return {el, wrap, pose, dispose: () => disposables.forEach(d => d.dispose())}
}

export async function mountFooterIcons(footer: HTMLElement, signal: AbortSignal) {
  const line = footer.querySelector<HTMLElement>('.sf-coords')!
  const spots = Array.from(line.querySelectorAll<HTMLElement>('.g3[data-g]'))
  const images = await Promise.all(spots.map(artwork))
  if (signal.aborted || !line.offsetWidth) return
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  canvas.className = 'footer-enamel'
  canvas.setAttribute('aria-hidden', 'true')
  const scene = new Scene(), camera = new OrthographicCamera(0, 1, 0, -1, .1, 500)
  camera.position.z = 200
  const sun = new DirectionalLight(0xfff9ee, 2.25)
  sun.position.set(-3, 6, 7)
  const rim = new DirectionalLight(0xffe5c9, 1.65)
  rim.position.set(4, 2, -3)
  scene.add(sun, rim, new AmbientLight(0xffffff, 1.77))
  const items = spots.map((el,i) => enamel(el, images[i]))
  for (const {wrap} of items) scene.add(wrap)
  let frame = 0
  function fit() {
    const r = line.getBoundingClientRect()
    if (!r.width || !r.height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(r.width, r.height, false)
    camera.right = r.width
    camera.bottom = -r.height
    camera.updateProjectionMatrix()
    for (const {el, wrap} of items) {
      const box = el.getBoundingClientRect()
      wrap.position.set(box.left - r.left + box.width/2, r.top - box.top - box.height/2, 0)
      wrap.scale.setScalar(box.height)
    }
    renderer.render(scene, camera)
  }
  const size = new ResizeObserver(fit)
  const stop = () => {
    cancelAnimationFrame(frame)
    size.disconnect()
    canvas.remove()
    items.forEach(it => it.dispose())
    renderer.dispose()
  }
  signal.addEventListener('abort',stop,{once:true})
  canvas.addEventListener('webglcontextlost',stop,{once:true,signal})
  // Start a single turn only on the line being used. No scroll loop or idle timer.
  const lines = new Set(spots.map(el => el.closest<HTMLElement>('a,.sf-l2')!))
  for (const row of lines) {
    const play = () => {
      if (!canvas.isConnected) return
      cancelAnimationFrame(frame)
      const start = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1,Math.max(0,(now-start)/540))
        for (const {el,pose} of items) pose(row.contains(el) ? t*t*(3-2*t) : 0)
        renderer.render(scene,camera)
        if (t < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    row.addEventListener('mouseenter',play,{signal})
    row.addEventListener('focus',play,{signal})
  }
  fit()
  size.observe(line)
  line.append(canvas)
}

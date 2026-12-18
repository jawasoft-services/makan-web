import { Group, Object3D, OrthographicCamera, Scene, Vector3 } from 'three'
import { animate, cubicBezier, easeOut, scroll } from 'framer-motion/dom'

// Makan Studio uses a 428pt content width. The 878pt artwork begins after
// the 48pt top inset. Keep the same camera for Discover and the open page.
const W = 428, H = 926
const peekTop = 826 - 132 - 8 // tab top − one-line title/category/chips − gap
const limit = (n: number) => Math.min(1, Math.max(0, n))
const range = (n: number, from: number, to: number) => limit((n - from) / (to - from))
const smooth = (t: number) => t * t * (3 - 2 * t)
const settle = cubicBezier(.2, .8, .2, 1)
const drop = cubicBezier(.3, .7, .3, 1)
const crownFrames = [
  [0, -22, -25, 0], [.30, 2, 6, 1], [.45, -8, -4, 1], [.60, 0, 2, 1],
  [.72, -4, -1, 1], [.84, 0, 0, 1], [.92, -1, 0, 1], [1, 0, 0, 1],
]

export function mountStudio(root: HTMLElement) {
  const get = (name: string) => root.querySelector<HTMLElement>('[data-part="' + name + '"]')!
  const screen = get('screen'), tip = get('tip')
  const tap = root.querySelector('input')!
  const track = root.closest<HTMLElement>('[data-journey]') ?? root
  const camera = new OrthographicCamera(0, W, 0, H, .1, 30)
  camera.position.z = 10
  camera.updateMatrixWorld()
  const scene = new Scene()
  const discover = new Group(), sheet = new Group(), content = new Group()
  scene.add(discover, sheet)
  sheet.add(content)
  const layers = Array.from(screen.querySelectorAll<HTMLElement>('[data-part]')).map(el => {
    const name = el.dataset.part!
    const parent = el.parentElement === screen ? (name === 'sheet' ? scene : discover)
      : el.parentElement === get('sheet') ? sheet : content
    const node = name === 'sheet' ? sheet : name === 'content' ? content : new Object3D()
    node.name = name
    if (!node.parent) parent.add(node)
    const x = (parseFloat(el.style.left) || 0) * W / 100
    const y = (parseFloat(el.style.top) || 0) * H / 100
    node.position.set(x, y, 0)
    return { node, el, x, y }
  })
  const objects = Object.fromEntries(layers.map(layer => [layer.node.name, layer]))
  const project = new Vector3(), origin = new Vector3()
  let scaleX = 0, scaleY = 0

  // Studio art was rendered to transparent planes in Three.js offline. Apply
  // the camera projection to their original images without a GPU loop on phones.
  function render() {
    scene.updateMatrixWorld()
    for (const { node, el, x, y } of layers) {
      project.setFromMatrixPosition(node.matrixWorld).project(camera)
      origin.setFromMatrixPosition(node.parent!.matrixWorld).project(camera)
      const left = ((project.x - origin.x) * W / 2 - x) * scaleX
      const top = ((origin.y - project.y) * H / 2 - y) * scaleY
      const transform = 'translate(' + left.toFixed(3) + 'px,' + top.toFixed(3) + 'px) rotate(' + node.rotation.z + 'rad) scale(' + node.scale.x + ')'
      if (transform !== el.style.transform) el.style.transform = transform
    }
  }

  // Native WordReveal and the first crown drop. The words run on their own
  // clock even after a fast swipe, so neither gets skipped. No idle hopping.
  let reveal: ReturnType<typeof animate> | undefined
  let revealed = false
  function dish(ms: number) {
    for (const [index, name] of ['harissa', 'prawns'].entries()) {
      const word = objects[name]
      const p = easeOut(range(ms - index * 80, 0, 504))
      word.node.position.y = word.y + 6 * (1 - p)
      word.el.style.opacity = String(p)
      word.el.style.filter = p < 1 ? 'blur(' + 4 * scaleX * (1 - p) + 'px)' : 'none'
    }
    const t = range(ms, 400, 1800)
    const i = Math.max(1, crownFrames.findIndex(([at]) => at >= t))
    const a = crownFrames[i - 1], b = crownFrames[i]
    const f = drop(range(t, a[0], b[0]))
    const crown = objects.crown
    crown.el.style.opacity = String(a[3] + (b[3] - a[3]) * f)
    crown.node.position.y = crown.y + a[1] + (b[1] - a[1]) * f
    crown.node.rotation.z = (a[2] + (b[2] - a[2]) * f) * Math.PI / 180
    tip.style.visibility = ms > 250 && phase > .76 && tap.checked ? 'visible' : 'hidden'
    tip.style.opacity = String(range(ms, 250, 550))
  }

  let phase = 0
  function draw(value: number) {
    phase = value
    const select = smooth(range(value, .055, .255))
    const pull = range(value, .405, .865)
    const open = pull < .72 ? pull : .72 + .28 * settle((pull - .72) / .28)
    const pin = range(value, .055, .22)
    const pop = 1 - Math.exp(-6.5 * pin) * (Math.cos(4 * pin) + 1.625 * Math.sin(4 * pin))
    objects.active.node.scale.setScalar(.79 + .21 * pop)
    objects.active.el.style.opacity = String(limit(pop))
    objects.rest.el.style.opacity = String(1 - limit(pop))
    objects.selected.el.style.opacity = String(select)
    objects.search.el.style.opacity = String(1 - select)
    objects.tray.node.position.y = 620 + 310 * select
    objects.locate.node.position.y = 562 + 67 * select
    objects.credit.node.position.y = 65 * select
    // One continuous place sheet. At peek its photo sits wholly above the
    // clipping edge. On drag, progressively reveal the 160pt photo area.
    sheet.position.y = (H - (H - peekTop) * select) * (1 - open)
    content.position.y = -160 * (1 - open)
    objects.sheet.el.style.borderRadius = (12 * (1 - open) * scaleX) + 'px ' + (12 * (1 - open) * scaleX) + 'px 0 0'
    objects.status.el.style.filter = sheet.position.y < 38 ? 'brightness(0) invert(1)' : 'none'
    for (const [i, name] of ['save', 'call', 'site'].entries()) {
      const action = objects[name], ms = open * 760 - i * 70
      action.el.style.opacity = String(easeOut(range(ms, 0, 120)))
      action.node.scale.setScalar(ms < 200 ? .94 + .1 * drop(range(ms, 0, 200)) : 1.04 - .04 * drop(range(ms, 200, 340)))
    }
    const showDish = open >= .42
    if (showDish !== revealed) {
      revealed = showDish
      reveal?.stop()
      dish(0)
      if (showDish) reveal = animate(0, 1800, {
        duration: .6, ease: 'linear', onUpdate: ms => { dish(ms); render() },
      })
    }
    tap.checked = open >= .82
    tip.style.visibility = tap.checked && Number(tip.style.opacity) > 0 ? 'visible' : 'hidden'
    root.dataset.state = open >= .999 ? 'order' : open > 0 ? 'opening' : select === 1 ? 'preview' : select > 0 ? 'selecting' : 'map'
    render()
  }

  let start = 0, end = 1
  let manual: { at: number; value: number } | undefined
  let tween: ReturnType<typeof animate> | undefined
  const position = () => range(window.scrollY, start, end)
  function fit() {
    const rect = screen.getBoundingClientRect()
    if (!rect.width) return
    scaleX = rect.width / W
    scaleY = rect.height / H
    const top = rect.top + window.scrollY
    const layout = getComputedStyle(track.firstElementChild!)
    const pinned = layout.position === 'sticky'
    // Wait for the near-you tray to reach the reading area. On a phone
    // the whole page keeps moving, so the preview must clear the bottom
    // of the viewport before the user starts pulling up its sheet.
    const visibleTop = Math.max(84, window.innerHeight - 826 * scaleY - 18)
    start = pinned ? Math.max(0, track.getBoundingClientRect().top + window.scrollY - parseFloat(layout.top))
      : Math.max(0, top - visibleTop - 34)
    end = pinned ? start + 340 : Math.max(start + 176, top - 84)
    draw(manual?.value ?? position())
  }
  root.dataset.renderer = 'three'
  if (tap.checked) manual = { at: 0, value: 1 }
  dish(0)
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(track)
  observer.observe(screen)
  window.addEventListener('resize', fit)
  const stop = scroll(() => {
    const now = position()
    if (manual) {
      const { at, value } = manual
      if (now === at) return
      tween?.stop()
      if (now === 0 || now === 1) manual = undefined
      else {
        // Continue from a manual stop in either direction without jumping.
        draw(now > at ? value + (1 - value) * (now - at) / (1 - at) : value * now / at)
        return
      }
    }
    draw(now)
  })
  // A pin can already be tapped while its place card is below the fold.
  // Navigate to that stop only on explicit activation, never on a scroll.
  const change = () => {
    tween?.stop()
    const to = phase < .23 ? .32 : phase < .82 ? 1 : 0
    if (matchMedia('(max-width: 820px)').matches) {
      const previewBottom = screen.getBoundingClientRect().top + 826 * scaleY
      if (to === .32 && previewBottom > window.innerHeight) {
        window.scrollTo({ top: start + to * (end - start), behavior: 'instant' })
      } else if (to === 1 && tip.getBoundingClientRect().bottom > window.innerHeight) {
        tip.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      }
    }
    manual = { at: position(), value: to }
    tween = animate(phase, to, {
      duration: .3, ease: [.2, .8, .2, 1], onUpdate: draw,
    })
  }
  tap.addEventListener('change', change)
  const passages = Array.from(root.closest('main')!.querySelectorAll<HTMLElement>('[data-passage]'))
  // SiteMotion measures the destination synchronously after this event.
  // Clear the 28px entrance offset before measuring a menu/keyboard jump.
  const resetPassages = () => passages.forEach(section => section.style.removeProperty('transform'))
  window.addEventListener('makan:jump', resetPassages)
  const removers = passages.map(section => scroll((progress: number) => {
    const enter = smooth(range(progress, 0, .22)), leave = smooth(range(progress, .78, 1))
    section.style.transform = 'translateY(' + ((1 - enter - leave) * 28) + 'px)'
  }, { target: section, offset: ['start end', 'end start'] }))
  return () => {
    stop()
    tween?.stop()
    reveal?.stop()
    removers.forEach(remove => remove())
    observer.disconnect()
    window.removeEventListener('resize', fit)
    tap.removeEventListener('change', change)
    window.removeEventListener('makan:jump', resetPassages)
    resetPassages()
    for (const { el } of layers) {
      for (const property of ['transform', 'filter', 'opacity', 'border-radius']) el.style.removeProperty(property)
    }
    tip.removeAttribute('style')
    delete root.dataset.renderer
    delete root.dataset.state
  }
}

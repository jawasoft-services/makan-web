import { Object3D, OrthographicCamera, Scene, Vector3 } from 'three'
import { animate, scroll } from 'framer-motion/dom'

// One square plane (a meal photo or a face) moves between real slots on Studio
// screens in a 428 × 926 pt projection. Each story phone lists its screens as
// [data-stop], the moving plane as [data-move] and its slots in data-slots
// ([x, y, size, radius] per stop). [data-with="n"] shows only on stop n.
// No render loop: Three.js projects once per animation frame of a change.
const width = 428, height = 926

export function mountRoll(root: HTMLElement) {
  const inputs = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-stop]'))
  const extras = Array.from(root.querySelectorAll<HTMLElement>('[data-with]'))
  const photo = root.querySelector<HTMLElement>('[data-move]')!
  const slots = JSON.parse(root.dataset.slots!) as number[][]
  const cuts = (root.dataset.cuts ?? '.47,.6').split(',').map(Number)
  const camera = new OrthographicCamera(0,width,0,height,.1,30)
  camera.position.z = 10
  camera.updateMatrixWorld()
  const scene = new Scene(), dish = new Object3D(), point = new Vector3()
  scene.add(dish)
  let active = inputs.findIndex(node => node.checked)
  let position = slots[active].slice(), opacity = panels.map((_,i) => Number(i === active))
  let move: ReturnType<typeof animate> | undefined
  let manual = false
  let ready = false
  root.dataset.engine = 'three'
  const draw = () => {
    const [x,y,size,radius] = position
    dish.position.set(x,y,0)
    dish.scale.setScalar(size/width)
    scene.updateMatrixWorld()
    point.setFromMatrixPosition(dish.matrixWorld).project(camera)
    photo.style.left = '0'
    photo.style.top = '0'
    photo.style.width = '100%'
    photo.style.transform = 'translate(' + (point.x+1)*50 + '%, ' + ((1-point.y)*height/width)*50 + '%) scale(' + dish.scale.x + ')'
    photo.style.borderRadius = 100*radius/size+'%'
    panels.forEach((el,i) => {el.style.opacity=String(opacity[i])})
    extras.forEach(el => {el.style.opacity=String(opacity[Number(el.dataset.with)])})
  }
  function show(index: number, immediate = false) {
    if(index === active) return
    move?.stop()
    active = index
    inputs[index].checked=true
    const from=position, previous=opacity
    const update = (p: number) => {
      position=from.map((v,i) => v+(slots[index][i]-v)*p)
      opacity=previous.map((v,i) => v+(Number(i===index)-v)*p)
      draw()
    }
    if (immediate) update(1)
    else move=animate(0,1,{duration:.28,ease:[.22,.72,.25,1],onUpdate:update})
  }
  const choose = (event: Event) => {
    manual=true
    show(Number((event.target as HTMLInputElement).value))
  }
  root.addEventListener('change',choose)
  // Scrolling shows the example once in either direction. A tap or a keyboard
  // choice always takes priority and the page never scrolls on the visitor's behalf.
  draw()
  const stop = scroll((progress: number) => {
    if (manual || root.contains(document.activeElement)) return
    const index = cuts.findIndex(cut => progress < cut)
    show(index < 0 ? cuts.length : index,!ready)
    ready = true
  },{target:root,offset:['start end','end start']})
  return () => {
    move?.stop()
    stop()
    root.removeEventListener('change',choose)
    for (const el of [...panels,...extras,photo]) el.removeAttribute('style')
    delete root.dataset.engine
  }
}

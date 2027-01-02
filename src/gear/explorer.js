import { equipmentOutlines } from './items.js'
import { strapContours } from './tiles.js'
const stage = document.querySelector('.stage')
const torso = document.querySelector('#torso')
const strap = document.querySelector('#strap')
const spindrift = document.querySelector('#spindrift')
// All paths use the original 720 × 1280 portrait coordinates.
const pack = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
pack.setAttribute('viewBox', '0 0 720 1280')
pack.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
pack.innerHTML = `
<style>
  .item { opacity:0;transition:opacity .23s ease;stroke-linejoin:round;stroke-linecap:round }
  [data-mode=idle] #idle.decoded ~ svg .item path {pointer-events:fill}
  [data-mode=idle] #idle.decoded ~ svg .item.lit {opacity:1}
</style>
<defs>
  <filter id="amber" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="1.25" result="edge"/>
    <feGaussianBlur stdDeviation="3.3" result="halo"/>
    <feMerge><feMergeNode in="edge"/><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>
<g class="item" id="osprey" stroke="#ffda99" stroke-width="1.35" fill="rgba(255,173,70,.006)">
  <path id="shell" filter="url(#amber)" d="
    M510 245 Q561 242 582 262 Q599 279 604 346 L602 348 L610 389
    Q616 387 617 417 L621 425 Q644 432 650 457 Q657 461 651 466 Q644 468 646 458
    Q639 436 620 429 Q613 434 609 428 L605 511 Q603 568 586 590
    L574 598 Q549 621 517 628 L515 606 Q530 585 524 563 L507 518
    Q495 476 474 446 Q500 438 529 397 Q543 386 541 369 L539 359
    Q549 305 523 287 Q508 274 487 288 Q475 305 465 333 L454 337 L464 299
    L477 293 L477 264 Q515 270 510 245 Z
    M610 394 L610 421 Q616 413 610 394 Z
    M364 282 Q328 289 323 333 L318 368 L341 360 L343 352 Q381 342 430 345 L431 331 Q389 327 346 337 Q351 309 364 282Z" fill-rule="evenodd"/>
  <path filter="url(#amber)" d="
    M289 536 Q297 523 312 525 L311 537 L414 539 Q423 523 479 519
    Q516 514 520 536 L526 575 Q528 598 501 592 Q417 596 414 560
    L310 555 Q307 580 291 585 Q278 578 284 547 Z"/>
  <path id="ribbon" stroke-width="1.1" filter="url(#amber)"/>
</g>`
stage.insertBefore(pack, spindrift)
const shell = pack.querySelector('#shell')
const ribbon = pack.querySelector('#ribbon')
strapContours[21] = 'M583 592 L592 590 Q615 610 633 640 L647 653 L643 658 Q623 632 609 616 L584 597 Z'
const moving = [shell]
for (const [id, outline] of Object.entries(equipmentOutlines)) {
  const group = shell.parentNode.cloneNode(false)
  group.id = id
  const path = document.createElementNS(pack.namespaceURI, 'path')
  path.setAttribute('filter', 'url(#amber)')
  path.setAttribute('d', outline)
  group.append(path)
  pack.insertBefore(group, shell.parentNode)
  if (!['gamma', 'renegade'].includes(id)) moving.push(group)
}
for (const part of moving) part.style.transformOrigin = '410px 620px'
function alignPack() {
  for (const part of moving) part.style.transform = torso.style.transform
  const frame = Number(strap.dataset.frame ?? 10)
  if (ribbon.getAttribute('d') !== strapContours[frame]) ribbon.setAttribute('d', strapContours[frame])
}
alignPack()
const observer = new MutationObserver(alignPack)
observer.observe(strap, { attributes:true, attributeFilter:['data-frame'] })
observer.observe(torso, { attributes:true, attributeFilter:['style'] })

const details = document.querySelector('#details')
const product = document.querySelector('#product')
const cards = {
  alpha: ['Arc’teryx', 'Alpha Jacket', [
    ['Shell', 'GORE-TEX'], ['Hood', 'StormHood™'], ['Ventilation', 'Pit zips'],
    ['Storage', 'Chest pockets']
  ]],
  gamma: ['Arc’teryx', 'Gamma Pant', [
    ['Fabric', 'Fortius™ 2.0'], ['Fabric weight', '186 g/m²'],
    ['Stretch', 'Four-way'], ['Pockets', '3 zippered']
  ]],
  renegade: ['LOWA', 'Renegade EVO GTX MID', [
    ['Upper', 'Nubuck leather'], ['Lining', 'GORE-TEX®'], ['Lacing', 'Two-zone'],
    ['Outsole', 'Vibram® Rene Trac®']
  ]],
  sphaera: ['Oakley', 'Sphaera', [
    ['Frame', 'O Matter™'], ['Nose pads', 'Unobtainium®'], ['Ventilation', 'Front vent']
  ]],
  beanie: ['Smartwool', 'Merino Reversible Cuff Beanie', [
    ['Fabric', '100% merino wool'], ['Knit', 'Interlock'], ['Design', 'Reversible']
  ]],
  osmo: ['DJI', 'Osmo Action 5 Pro', [
    ['Sensor', '1/1.3″ CMOS'], ['Video', '4K at 120 fps'], ['Weight', '146 g'],
    ['Waterproof depth', '20 m'], ['Dimensions', '70.5 × 44.2 × 32.8 mm']
  ]]
}
const brand = details.querySelector('.brand')
const title = details.querySelector('h1')
const specs = details.querySelector('dl')
const backpackCard = [brand.textContent, title.textContent, Array.from(specs.children, row =>
  [row.firstElementChild.textContent, row.lastElementChild.textContent])]

const dismiss = document.querySelector('#dismiss')
const statusText = product.querySelector('span')
let viewer, selected, visibleModel
let detailVersion = 0
function syncViewer() {
  viewer?.animate(visibleModel === selected && !details.inert && !document.hidden && !product.hidden)
}
function closeDetails() {
  detailVersion++
  viewer?.cancelDownload()
  details.inert=true
  details.classList.remove('open')
  syncViewer()
}
for (const scene of document.querySelectorAll('.cave, .taihang')) {
  scene.addEventListener('gear-details', ({detail}) => openDetails(detail.id,detail.card))
}
async function openDetails(id,caveCard) {
  if((!caveCard && document.body.dataset.mode!=='idle') || !matchMedia('(hover:hover) and (pointer:fine)').matches)return
  const [name, model, rows] = cards[id] ?? caveCard ?? backpackCard
  brand.textContent = name
  title.textContent = model
  specs.replaceChildren(...rows.map(([key, value]) => {
    const row = document.createElement('div')
    const label = document.createElement('dt')
    const text = document.createElement('dd')
    label.textContent = key
    text.textContent = value
    row.append(label, text)
    return row
  }))
  const version = ++detailVersion
  selected=id
  product.hidden = id !== 'osprey' && id !== 'renegade'
  product.setAttribute('aria-label','Rotate '+model+' by dragging or using the arrow keys')
  visibleModel=null
  syncViewer()
  details.inert=false
  details.classList.add('open')
  dismiss.focus({preventScroll:true})
  if(product.hidden) return viewer?.cancelDownload()
  statusText.hidden=false
  statusText.textContent='Loading model…'
  try {
    const {createViewer} = await import('./viewer.js')
    if(version!==detailVersion)return
    viewer ??= createViewer(product)
    const scene = await viewer.display(id)
    if(version!==detailVersion)return
    viewer.show(id,scene)
    visibleModel=id
    statusText.hidden=true
    syncViewer()
  } catch(error) {
    if(version!==detailVersion)return
    console.error(error)
    statusText.textContent='3D preview unavailable'
  }
}
const alpineLabel = document.createElement('div')
alpineLabel.id = 'alpine-label'
alpineLabel.className = 'gear-label'
alpineLabel.hidden = true
const main = stage.parentElement
main.append(alpineLabel)
let highlighted
function highlight(item) {
  highlighted?.classList.remove('lit')
  highlighted = item
  alpineLabel.hidden = !item
  if (!item) return
  item.classList.add('lit')
  const [name, model] = cards[item.id] ?? backpackCard
  const line = document.createElement('strong')
  line.textContent = model
  alpineLabel.replaceChildren(name, line)
}
for (const item of pack.querySelectorAll('.item')) {
  item.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') highlight(item)
  })
  item.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && highlighted === item) highlight(null)
  })
  item.addEventListener('click', () => {
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      highlight(null)
      openDetails(item.id)
    } else highlight(item)
  })
}
main.addEventListener('click', event => {
  if (!event.target.closest('.item')) highlight(null)
})
new MutationObserver(() => highlight(null)).observe(main, {attributeFilter:['data-place']})
dismiss.addEventListener('click',closeDetails)
document.addEventListener('keydown',event=>{
  if(event.key==='Escape')closeDetails()
})
document.addEventListener('pointerdown',event=>{
  if(!details.inert && !details.contains(event.target) && !event.target.closest('.item'))closeDetails()
})
document.addEventListener('visibilitychange',syncViewer)

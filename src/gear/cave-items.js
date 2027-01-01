import motion from './cave-motion.json'
import './cave-items.css'

const cards = {
  beta:['Arc’teryx','Beta AR Jacket',[['Type','Waterproof shell'],['Fabric','GORE-TEX PRO'],['Hood','Helmet compatible'],['Ventilation','Pit zips']]],
  mh500:['Decathlon','MH500',[['Type','Waterproof overtrousers'],['Waterproofing','15,000 mm'],['Side zips','Above knee'],['Storage','Packs into pocket']]],
  storm:['Black Diamond','Storm 500',[['Type','Headlamp'],['Max output','500 lm'],['Protection','IP67'],['Night vision','Red, green, blue']]],
  nano:['Gregory','Nano 20',[['Type','Daypack'],['Capacity','20 L'],['Hydration','Separate sleeve'],['Chest strap','One-hand buckle']]],
  renegade:['LOWA','Renegade EVO GTX MID']
}
const root=document.querySelector('.cave')
const film=document.querySelector('#cave-film')
const ns='http://www.w3.org/2000/svg'
const svg=document.createElementNS(ns,'svg')
svg.setAttribute('viewBox','0 0 720 1280')
svg.id='cave-items'
const label=document.createElement('div')
label.id='cave-label'
label.className='gear-label'
root.append(svg,label)
const groups=new Map()
function select(id) {
  for (const [key,group] of groups) group.classList.toggle('lit',key===id)
  label.hidden=!id
  if (!id) return
  const [brand,model]=cards[id]
  const name=document.createElement('strong')
  name.textContent=model
  label.replaceChildren(brand,name)
}
for (const [id,[brand,model]] of Object.entries(cards)) {
  const group=document.createElementNS(ns,'g')
  group.setAttribute('role','button')
  group.setAttribute('aria-label',brand+' '+model)
  group.classList.add('item')
  svg.append(group)
  groups.set(id,group)
  group.onpointerenter=()=>select(id)
  group.onpointerleave=e=>{if(e.pointerType==='mouse')select(null)}
  group.onfocus=()=>select(id)
  group.onblur=()=>select(null)
  group.onclick=()=>{
    if(matchMedia('(hover:hover) and (pointer:fine)').matches){
      select(null)
      root.dispatchEvent(new CustomEvent('gear-details',{detail:{id,card:cards[id]}}))
    } else select(id)
  }
  group.onkeydown=e=>{
    if(['Enter',' '].includes(e.key)){e.preventDefault();group.onclick()}
  }
}
root.addEventListener('click',e=>{if(!e.target.closest('.item'))select(null)})
// One indexed mesh for both SVG painting and hit testing. See scripts/track-cave.py.
const tracks=Object.entries(motion.paths).map(([id,loops])=>{
  const path=document.createElementNS(ns,'path')
  groups.get(id).append(path)
  return {path,loops}
})
const frames=motion.frames.map(data=>Int8Array.from(atob(data),c=>c.charCodeAt(0)))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let last=-1
function paint(time){
  const start = film.dataset.idle ? 0 : 8
  const frame = reduced.matches ? 0 : Math.floor((time-start)*24+0.0001)%frames.length
  const active=root.parentElement.dataset.place==='cave' && frame>=0
  if(!active){
    svg.style.display='none'
    select(null)
    last=-1
    return
  }
  if(last===frame)return
  last=frame
  svg.style.display='block'
  const offsets=frames[frame]
  const points=motion.points.map(([x,y],i)=>
    (x+offsets[2*i]/4)+','+(y+offsets[2*i+1]/4))
  for(const {path,loops} of tracks){
    path.setAttribute('d',loops.map(loop=>'M'+loop.map(i=>points[i]).join(' ')+'Z').join(' '))
  }
}
function sync(){paint(film.currentTime)}
for(const group of groups.values())group.setAttribute('tabindex','0')
if(film.requestVideoFrameCallback){
  const next=(_,info)=>{
    paint(info.mediaTime)
    film.requestVideoFrameCallback(next)
  }
  film.requestVideoFrameCallback(next)
}else{
  const tick=()=>{
    sync()
    if(!film.paused)requestAnimationFrame(tick)
  }
  film.addEventListener('playing',tick)
}
for(const event of ['seeked','emptied','pause'])film.addEventListener(event,sync)
reduced.addEventListener('change',sync)
new MutationObserver(sync).observe(root.parentElement,{attributes:true,attributeFilter:['data-place']})
sync()

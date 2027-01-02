import { lazyItems } from './tracked-items.js'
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
export const prepareCaveItems = lazyItems('cave', root, film, new URL('./cave-motion.json', import.meta.url), cards)
export const nano = cards.nano

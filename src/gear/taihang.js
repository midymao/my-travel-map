import { lazyItems } from './tracked-items.js'
import { nano } from './cave-items.js'

const root = document.querySelector('.taihang')
const intro = document.querySelector('#taihang-intro')
const idle = document.querySelector('#taihang-idle')
const button = document.querySelector('button[data-place=taihang]')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const portrait = matchMedia('(max-aspect-ratio: 9/16)')
let active = false
let completed = false

const cards = {
  jacket: ['Patagonia', 'R2 Fleece Jacket', [
    ['Type', 'Midlayer'], ['Fabric', 'Fleece'], ['Closure', 'Full zip'], ['Collar', 'Stand-up']
  ]],
  pants: ['Patagonia', 'R2 Fleece Pants', [
    ['Type', 'Insulating pants'], ['Fabric', 'Fleece'], ['Length', 'Full length']
  ]],
  sphaera: ['Oakley', 'Sphaera'],
  renegade: ['LOWA', 'Renegade EVO GTX MID'],
  nano
}
export const prepareTaihangItems = lazyItems('taihang', root, idle, new URL('./taihang-motion.json', import.meta.url), cards, () => root.hasAttribute('data-rest'))

function retry(show) {
  button.toggleAttribute('data-retry', show)
  button.querySelector('span').textContent = show ? '▶ Hiking' : 'Hiking'
}

// The two encodes have identical timing. Preserve the playhead across
// rotation and discard a stale preload when the aspect ratio changes.
function prepare(video, clip) {
  const src = '/gear/taihang/' + (portrait.matches ? '' : 'wide-') + clip + '.mp4'
  if (video.getAttribute('src') === src && !video.error) return
  const time = video.currentTime
  video.muted = true
  video.preload = 'auto'
  video.src = src
  if (time > 0 && time < 8) video.currentTime = time
}

// Only a deliberate selection restarts the walk. Visibility and rotation
// events use syncTaihang directly so that they preserve the current phase.
export function restartTaihang() {
  completed = false
  root.removeAttribute('data-rest')
  for (const video of [intro, idle]) {
    video.pause()
    if (video.currentTime > 0) {
      if (video.seekable.length && video.seekable.start(0) === 0) video.currentTime = 0
      else video.load()
    }
  }
  syncTaihang(true)
}

export function syncTaihang(selected) {
  active = selected
  retry(false)
  if (!active || document.hidden || reduced.matches) {
    intro.pause()
    idle.pause()
    return
  }
  const current = completed ? idle : intro
  prepare(current, completed ? 'idle' : 'intro')
  current.play().catch(error => {
    if (active && !document.hidden && error.name !== 'AbortError') retry(true)
  })
}
intro.addEventListener('playing', () => prepare(idle, 'idle'))
intro.addEventListener('ended', () => {
  if (!intro.ended) return
  completed = true
  syncTaihang(active)
})
idle.addEventListener('playing', () => {
  if (!completed || idle.paused) return
  root.setAttribute('data-rest', '')
  retry(false)
})
document.addEventListener('visibilitychange', () => syncTaihang(active))
reduced.addEventListener('change', () => syncTaihang(active))
portrait.addEventListener('change', () => syncTaihang(active))

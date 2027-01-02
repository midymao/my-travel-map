import { paintCollage } from '../components/collage'
import { prepareCaveItems } from './cave-items.js'
import { restartTaihang, syncTaihang, prepareTaihangItems } from './taihang.js'
const initialPlace = new URLSearchParams(location.search).get('scene')
let caveActive = initialPlace === 'cave'
let taihangActive = initialPlace === 'taihang'
const film = document.querySelector('video')
const spindrift = document.querySelector('#spindrift')
const wind = document.querySelector('#alpine-wind')
const still = document.querySelector('#idle')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const canvas = document.querySelector('#weather')
const ctx = canvas.getContext('2d')

let mode = 'ready'
let resume = false
let request = 0
let last = 0
let elapsed = 0
let flakes = []

const stage = document.querySelector('.stage')
const torso = document.querySelector('#torso')
const strap = document.querySelector('#strap').getContext('2d')
const sheet = new Image()
let preparingAlpine = false
let idleTime = 0
let strapTime = 10
let currentTile = -1

// Source coordinates. The waist stays anchored, with a soft edge over the jacket.
function prepareTorso() {
  const layer = torso.getContext('2d')
  layer.translate(-210, -40)
  layer.filter = 'blur(3px)'
  layer.fill(new Path2D('M332 144 Q358 53 441 78 Q500 83 483 195 L520 232 Q624 226 622 375 L672 478 L620 490 L606 564 L577 582 L513 580 L512 611 L278 603 L267 521 L295 510 L295 485 L238 474 L228 398 L292 298 L344 273 L335 227 L354 216 Z'))
  layer.filter = 'none'
  layer.globalCompositeOperation = 'source-in'
  layer.drawImage(still, 0, 0)
  layer.globalCompositeOperation = 'destination-in'
  const fade = layer.createLinearGradient(0, 528, 0, 610)
  fade.addColorStop(0, 'black')
  fade.addColorStop(1, 'transparent')
  layer.fillStyle = fade
  layer.fillRect(210, 40, 480, 580)
}

// Integrated head displacement from motion.csv, every three frames from 151.
const displacement = [0, .36, 1, 1.76, 2.02, 1.98, 1.59, .78, 0]
function animatePortrait(dt) {
  idleTime += dt
  const phase = (idleTime * 2.45 + .36 * Math.sin(idleTime * .83)) % 8
  const index = Math.floor(phase)
  const offset = displacement[index] + (displacement[index+1] - displacement[index]) * (phase-index)
  const drift = offset * 1.65 + 1.35 * Math.sin(idleTime * 1.14)
  torso.style.transform = 'rotate(' + drift / 480 + 'rad)'

  // Forward samples 141–169. Only the strap moves within this patch.
  strapTime = (strapTime + dt * (18 + 3 * Math.sin(idleTime * 1.7))) % 29
  const tile = Math.floor(strapTime)
  if (tile !== currentTile) {
    strap.drawImage(sheet, tile % 6 * 112, Math.floor(tile / 6) * 104, 112, 104, 0, 0, 112, 104)
    currentTile = tile
    strap.canvas.dataset.frame = tile
  }
}

// Both weather tracks start at source frame 31. Follow the intro, then the centre pass.
const gustStart = 31 / 24
let desktop = false
let nextWindCheck = 0
function alignWind(now) {
  if (!desktop || now < nextWindCheck || !wind.duration) return
  nextWindCheck = now + 200
  const target = mode === 'playing' ? film.currentTime - gustStart : spindrift.currentTime
  if (target < 0 || (mode === 'idle' && spindrift.paused)) return
  if (wind.paused) {
    wind.currentTime = target
    wind.play().catch(() => wind.classList.remove('running'))
    return
  }
  const period = wind.duration
  const drift = (target - wind.currentTime + 1.5 * period) % period - period / 2
  if (Math.abs(drift) > .16) wind.currentTime = target
  wind.playbackRate = 1 + Math.max(-.04, Math.min(.04, drift * .6))
}

function syncWind() {
  desktop = getComputedStyle(wind).display !== 'none'
  const enabled = !motion.matches && desktop
  if (!enabled || (document.hidden || caveActive || taihangActive) || !['playing','idle'].includes(mode)) {
    wind.pause()
    if (!enabled || mode === 'ready') wind.classList.remove('running')
    return
  }
  if (!wind.hasAttribute('src')) {
    wind.muted = true
    wind.preload = 'auto'
    wind.src = '/gear/AlpineWind.mp4'
  }
  nextWindCheck = 0
}
wind.onplaying = () => wind.classList.add('running')
wind.onerror = () => wind.classList.remove('running')

function resize() {
  syncWind()
  // Keep the entire moving strap inside the right edge, even on tall phones.
  const height = Math.min(innerHeight, Math.floor(innerWidth * 2))
  const width = Math.round(height * 9 / 16)
  const extra = innerHeight - height
  stage.classList.toggle('extended', width >= innerWidth)
  stage.style.setProperty('--sky', extra + 'px')
  Object.assign(stage.style, {
    width: width + 'px', height: height + 'px',
    left: Math.round((innerWidth - width) / 2) + 'px',
    top: extra + 'px'
  })
  const scale = Math.min(1.5, devicePixelRatio, 1600 / innerWidth)
  canvas.width = innerWidth * scale
  canvas.height = innerHeight * scale
  flakes = Array.from({length: Math.min(38, Math.ceil(innerWidth / innerHeight * 32))}, () => ({
    x: Math.random(), y: Math.random(), depth: Math.random(), phase: Math.random() * 6.28
  }))
}
// The black frames at both ends of this isolated pass contribute no light.
function loadSpindrift() {
  if (spindrift.hasAttribute('src')) return
  spindrift.muted = true
  spindrift.preload = 'auto'
  spindrift.src = '/gear/Spindrift.mp4'
}
function syncSpindrift() {
  if (mode === 'idle' && !(document.hidden || caveActive || taihangActive) && !motion.matches) {
    loadSpindrift()
    if (desktop && film.ended && !wind.paused && spindrift.paused && spindrift.readyState) {
      spindrift.currentTime = wind.currentTime
    }
    spindrift.play().catch(() => spindrift.classList.remove('running'))
    return
  }
  spindrift.pause()
  spindrift.classList.remove('running')
  if (mode !== 'idle' && spindrift.readyState) spindrift.currentTime = 0
}
spindrift.onplaying = () => {
  if (mode === 'idle' && !spindrift.paused) spindrift.classList.add('running')
}
spindrift.onerror = () => spindrift.classList.remove('running')

function draw(now) {
  request = requestAnimationFrame(draw)
  if (now - last < 30) return
  const dt = Math.min(0.055, (now - last) / 1000)
  last = now
  elapsed += dt
  alignWind(now)
  if (mode === 'idle' && stage.classList.contains('animated')) animatePortrait(dt)
  const {width, height} = canvas
  const gain = mode === 'idle' ? 1 : Math.min(1, Math.max(0, (film.currentTime - 4.65) / 1.52))
  if (!gain) return
  loadSpindrift()
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#fff'
  for (const p of flakes) {
    const speed = (0.09 + 0.19 * p.depth) * dt
    p.x = (p.x + speed * height / width * (0.68 + 0.26 * Math.sin(elapsed * 1.7) + 0.15 * Math.sin(elapsed + p.phase))) % 1
    p.y = (p.y + speed) % 1
    ctx.globalAlpha = gain * (0.11 + 0.27 * p.depth) * (0.75 + 0.25 * Math.sin(elapsed * 2 + p.phase))
    const radius = height / 1280 * (0.6 + p.depth ** 2 * 1.4)
    ctx.beginPath()
    ctx.ellipse(p.x * width, p.y * height, radius, radius * 1.85, -0.6, 0, Math.PI * 2)
    ctx.fill()
  }
}
function update(state) {
  if (state === 'playing' && mode !== 'paused' && film.currentTime < .3) {
    idleTime = 0
    strapTime = 10
    currentTile = -1
    delete strap.canvas.dataset.frame
    torso.style.transform = ''
    strap.clearRect(0, 0, 112, 104)
  }
  mode = state
  document.body.dataset.mode = state
  syncSpindrift()
  syncWind()
  cancelAnimationFrame(request)
  if (!(document.hidden || caveActive || taihangActive) && !motion.matches && ['playing','idle'].includes(mode)) {
    request = requestAnimationFrame(draw)
  }
}
function play() {
  resume = false
  if (film.ended) film.currentTime = 0
  film.play().catch(() => {
    if (film.paused && !film.ended) update('ready')
  })
}
function freeze() {
  film.pause()
  ctx.clearRect(0,0,canvas.width,canvas.height)
  update('idle')
}
resize()
addEventListener('resize',resize)
film.muted = true
film.onplaying = () => {
  if (document.hidden || caveActive || taihangActive) {
    resume = true
    film.pause()
    return
  }
  ctx.clearRect(0,0,canvas.width,canvas.height)
  delete alpineButton.dataset.retry
  alpineButton.querySelector('span').textContent = 'Alpine'
  update('playing')
}
film.onended = () => update('idle')
film.onerror = freeze
document.onvisibilitychange = () => {
  if (document.hidden || caveActive || taihangActive) {
    syncSpindrift()
    syncWind()
    resume = !film.paused
    film.pause()
    cancelAnimationFrame(request)
  } else if (resume && !film.ended) play()
  else update(mode)
}
motion.onchange = () => {
  resume = false
  if (motion.matches) {
    torso.style.transform = ''
    strap.clearRect(0, 0, 112, 104)
    currentTile = -1
    delete strap.canvas.dataset.frame
    freeze()
  }
  else {
    if (preparingAlpine && sheet.naturalWidth) stage.classList.add('animated')
    update(mode)
  }
}
function prepareScene(place) {
  if (place === 'cave') return prepareCaveItems()
  if (place === 'taihang') return prepareTaihangItems()
  if (preparingAlpine) return
  preparingAlpine = true
  still.src = still.dataset.src
  const decoded = still.decode().then(() => still.classList.add('decoded'))
  sheet.src = '/gear/Strap.webp'
  return Promise.all([decoded, sheet.decode()]).then(() => {
    prepareTorso()
    stage.classList.toggle('animated', !motion.matches)
  })
}

const loader = document.querySelector('.home-loading')
const retry = loader.querySelector('[data-load-retry]')
const alpineButton = document.querySelector('button[data-place=alpine]')
const detail = loader.querySelector('[data-load-detail]')
let playbackTimer
function revealGear() {
  clearTimeout(playbackTimer)
  document.removeEventListener('WeixinJSBridgeReady', startFilm)
  loader.hidden = true
  delete document.documentElement.dataset.homeLoadingActive
  document.querySelectorAll('.site-header,main,.scenes').forEach(el => el.inert = false)
}
function enterIdle() {
  if (loader.hidden || !retry.hidden) return
  freeze()
  if (!motion.matches) {
    alpineButton.dataset.retry = ''
    alpineButton.querySelector('span').textContent = '▶ Alpine'
  }
  revealGear()
}
function failed() {
  clearTimeout(playbackTimer)
  retry.hidden = false
  detail.textContent = '资源加载失败，请重试'
}
retry.onclick = () => location.reload()
function startFilm() {
  if (loader.hidden || motion.matches) return
  film.muted = true
  film.defaultMuted = true
  clearTimeout(playbackTimer)
  playbackTimer = setTimeout(enterIdle, 2500)
  film.play()?.catch(() => {
    // Give WeChat's bridge a chance to become ready before showing the idle scene.
    if (film.paused && !loader.hidden) {
      clearTimeout(playbackTimer)
      playbackTimer = setTimeout(enterIdle, 600)
    }
  })
}
function cacheVideo(video, src) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('GET', src)
    request.setRequestHeader('Range', 'bytes=0-')
    request.responseType = 'blob'
    request.timeout = 45000
    request.onerror = request.ontimeout = () => reject(new Error(src))
    request.onload = () => {
      const size = request.response?.size
      const range = request.getResponseHeader('Content-Range')
      const complete = request.status === 200 ||
        (request.status === 206 && range === 'bytes 0-' + (size - 1) + '/' + size)
      if (!complete || !size) {
        reject(new Error(src))
        return
      }
      video.preload = 'auto'
      video.src = URL.createObjectURL(request.response)
      resolve()
    }
    request.send()
  })
}
async function startGear() {
  await paintCollage()
  if (caveActive || taihangActive) {
    prepareScene(initialPlace)
    update('ready')
    revealGear()
    return
  }
  const assets = [prepareScene('alpine')]
  const images = [film.poster]
  if (getComputedStyle(document.querySelector('.landscape')).backgroundImage !== 'none') images.push('/gear/Panorama.webp')
  if (stage.classList.contains('extended')) images.push('/gear/Sky.webp')
  for (const url of images) {
    const image = new Image()
    image.src = url
    assets.push(image.decode())
  }
  if (!motion.matches) {
    assets.push(cacheVideo(film, film.dataset.src), cacheVideo(spindrift, '/gear/Spindrift.mp4'))
    if (desktop) assets.push(cacheVideo(wind, '/gear/AlpineWind.mp4'))
  }
  await Promise.all(assets)
  if (motion.matches) {
    freeze()
    revealGear()
    return
  }
  function checkPlayback() {
    if (film.paused || film.currentTime <= 0) return
    film.removeEventListener('timeupdate', checkPlayback)
    revealGear()
  }
  film.addEventListener('timeupdate', checkPlayback)
  film.onerror = () => loader.hidden ? freeze() : enterIdle()
  document.addEventListener('WeixinJSBridgeReady', startFilm, {once:true})
  startFilm()
}
startGear().catch(failed)

import('./explorer.js')

const cave = document.querySelector('#cave-film')
const main = document.querySelector('main')
const choices = document.querySelectorAll('[data-place]')
const caveButton = document.querySelector('button[data-place="cave"]')
const caveText = caveButton.querySelector('span')
let retryNeeded = false
let pauseTimer
function setRetry(needed) {
  retryNeeded = needed
  caveButton.toggleAttribute('data-retry', needed)
  caveText.textContent = needed ? '▶  播放 Cave' : 'Cave'
}
const mobileCave = matchMedia('(pointer:coarse), (max-width:760px)').matches
const caveSource = mobileCave ? '/gear/cave/mobile.mp4' : '/gear/cave/scene.mp4'
const idleSource = '/gear/cave/mobile-idle.mp4'
let stallTimer
let download
let localVideo

function stopCave() {
  clearTimeout(pauseTimer)
  clearTimeout(stallTimer)
  download?.abort()
  download = undefined
  cave.pause()
  cave.classList.remove('running')
  setRetry(false)
}

function showRetry() {
  clearTimeout(stallTimer)
  cave.classList.remove('running')
  if (caveActive && !document.hidden && !motion.matches) setRetry(true)
}

// Some mobile decoders need byte ranges even when the server returns a full MP4.
async function recoverCave(position = cave.currentTime) {
  if (!caveActive || document.hidden || motion.matches || download) return
  if (mobileCave || localVideo) {
    showRetry()
    return
  }
  const controller = new AbortController()
  download = controller
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(caveSource, {signal:controller.signal})
    if (!response.ok) throw new Error('Cave video unavailable')
    const data = await response.blob()
    if (controller.signal.aborted) return
    localVideo = URL.createObjectURL(data)
    cave.src = localVideo
    if (position > 0) cave.currentTime = position
    download = undefined
    playCave()
  } catch {
    if (download === controller) showRetry()
  } finally {
    clearTimeout(timeout)
    if (download === controller) download = undefined
  }
}

function watchCave() {
  clearTimeout(stallTimer)
  if (!caveActive || document.hidden || motion.matches || download || retryNeeded) return
  stallTimer = setTimeout(() => {
    if (cave.paused || localVideo) showRetry()
    else recoverCave()
  }, 4500)
}

function playCave() {
  setRetry(false)
  cave.muted = true
  cave.playsInline = true
  if (!cave.hasAttribute('src')) cave.src = localVideo || caveSource
  if (cave.ended) return resumeIdle()
  watchCave()
  cave.play().catch(error => {
    if (error.name === 'NotAllowedError') showRetry()
    else if (error.name !== 'AbortError') recoverCave()
  })
}

function syncCave() {
  if (!caveActive || document.hidden || motion.matches) {
    stopCave()
    if (motion.matches) {
      delete cave.dataset.idle
      cave.loop = false
    }
    if (motion.matches && cave.hasAttribute('src')) {
      cave.removeAttribute('src')
      cave.load()
    }
  } else playCave()
}

function retryPlayback() {
  if (cave.error || (mobileCave && cave.readyState < 2)) {
    if (localVideo) {
      URL.revokeObjectURL(localVideo)
      localVideo = undefined
      cave.src = caveSource
    }
    cave.load()
  }
  playCave()
}
cave.addEventListener('error', () => recoverCave())
cave.addEventListener('waiting', watchCave)
cave.addEventListener('playing', () => {
  clearTimeout(pauseTimer)
  if (!caveActive || document.hidden || motion.matches || cave.paused) return
  cave.classList.add('running')
  setRetry(false)
  watchCave()
})
cave.addEventListener('timeupdate', watchCave)
cave.addEventListener('pause', () => {
  clearTimeout(pauseTimer)
  if (cave.ended || !caveActive || document.hidden || motion.matches) return
  // WebKit may emit a transient pause at either side of the loop boundary.
  pauseTimer = setTimeout(() => {
    if (caveActive && cave.paused && !cave.ended && !retryNeeded && !download) syncCave()
  }, 300)
})
// Wait for the seek to finish before play(), which restarts ended media at zero.
function resumeIdle() {
  if (!caveActive || motion.matches) return
  if (mobileCave) {
    if (cave.dataset.idle) {
      cave.currentTime = 0
      if (!cave.ended) playCave()
      return
    }
    cave.classList.remove('running')
    cave.dataset.idle = 'true'
    cave.loop = true
    cave.src = idleSource
    playCave()
    return
  }
  if (!cave.seekable.length || cave.seekable.end(cave.seekable.length - 1) < 8) {
    recoverCave(8)
    return
  }
  cave.addEventListener('seeked', () => {
    // A server ignoring byte ranges can silently reset the seek to zero.
    if (cave.currentTime < 7.95) recoverCave(8)
    else syncCave()
  }, {once:true})
  cave.currentTime = 8
}
cave.addEventListener('ended', resumeIdle)
document.addEventListener('visibilitychange', syncCave)
motion.addEventListener('change', syncCave)
function showScene(startPlayback = true) {
  main.dataset.place = taihangActive ? 'taihang' : caveActive ? 'cave' : 'alpine'
  syncTaihang(taihangActive)
  for (const button of choices) {
    button.setAttribute('aria-pressed',String(button.dataset.place === main.dataset.place))
  }
  if (startPlayback) syncCave()
}
showScene()
let transition = 0
for (const button of choices) {
  button.addEventListener('click',async () => {
    // A second tap during the fade supersedes the pending scene. Start playback
    // in the new tap handler so mobile browsers retain the user gesture.
    const changing = main.classList.contains('changing')
    if (changing && button.getAttribute('aria-pressed') === 'true') return
    prepareScene(button.dataset.place)?.catch(failed)
    if (!changing && button.dataset.place === main.dataset.place) {
      if (button === alpineButton && button.hasAttribute('data-retry') && !motion.matches) {
        film.play()?.catch(freeze)
      }
      if (caveActive && retryNeeded) retryPlayback()
      if (taihangActive) {
        document.querySelector('#dismiss').click()
        if (button.hasAttribute('data-retry')) syncTaihang(true)
        else restartTaihang()
      }
      return
    }
    const ticket = ++transition
    for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button))
    document.querySelector('#dismiss').click()
    main.classList.add('changing')
    // Keep play() inside the tap handler, before the asynchronous fade.
    if (button.dataset.place === 'taihang') restartTaihang()
    const enteringCave = button.dataset.place === 'cave'
    if (enteringCave && !motion.matches) {
      if (cave.dataset.idle) {
        delete cave.dataset.idle
        cave.loop = false
        cave.src = caveSource
      }
      caveActive = true
      if (cave.readyState) cave.currentTime = 0
      playCave()
    }
    if (!motion.matches) await new Promise(resolve => setTimeout(resolve,330))
    if (ticket !== transition) return
    caveActive = enteringCave
    taihangActive = button.dataset.place === 'taihang'
    if (caveActive || taihangActive) {
      film.pause()
      resume = false
      update('ready')
    }
    const url = new URL(location.href)
    if (caveActive || taihangActive) url.searchParams.set("scene", button.dataset.place)
    else url.searchParams.delete("scene")
    history.replaceState(history.state, "", url)
    showScene(!caveActive || motion.matches || (cave.paused && !retryNeeded && !download))
    if (!caveActive && !taihangActive) {
      resize()
      if (motion.matches) freeze()
      else {
        if (!film.hasAttribute('src')) film.src = film.dataset.src
        film.currentTime = 0
        play()
      }
    }
    main.classList.remove('changing')
  })
}

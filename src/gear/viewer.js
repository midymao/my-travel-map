import * as THREE from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

async function decodeModel(id, signal) {
  const files = id === 'renegade' ? ['renegade-0', 'renegade-1'] : ['talon-0']
  const parts = await Promise.all(files.map(async file => {
    const response = await fetch('/gear/' + file + '.bin', { signal })
    if (!response.ok) throw new Error('Model download failed')
    return response.arrayBuffer()
  }))
  signal.throwIfAborted?.()
  const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))
  const data = await new Response(stream).arrayBuffer()
  signal.throwIfAborted?.()
  const {scene:model} = await new GLTFLoader().parseAsync(data,'')
  return model
}

export function createViewer(host) {
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio*1.5))
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,12)
  camera.position.z=4
  const pivot = new THREE.Group()
  // Sample the weave in local space so it stays fixed during rotation.
  function fabric(shader) {
    shader.vertexShader='varying vec3 textile;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n textile = position;')
    shader.fragmentShader='varying vec3 textile;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 uvFabric = vec2(textile.x + textile.z, textile.y) * 150.0;
      vec2 cell = abs(fract(uvFabric)-0.5);
      vec2 aa = max(fwidth(uvFabric), vec2(0.001));
      vec2 thread = (1.0-smoothstep(vec2(0.0),aa+0.06,cell)) * (1.0-smoothstep(0.2,0.75,aa));
      diffuseColor.rgb *= vec3(0.78,0.84,0.93) * (0.94 + 0.17*(thread.x+thread.y));
    `)
  }
  function prepare(model,boot) {
    model.traverse(obj=>{
      if(!obj.isMesh) return
      const m=obj.material
      if(boot){
        if(m.map){
          m.roughness=.85
          m.map.colorSpace=THREE.NoColorSpace
          m.map.wrapS=m.map.wrapT=THREE.ClampToEdgeWrapping
          m.map.anisotropy=8
          m.color.setRGB(.051,.028,.018)
          m.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
              float mark = texture2D(map,vMapUv).r;
              diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.20,.19,.19),mark);
            `)
          }
        }
        return
      }
      if(/ripstop|stretch|knit|mesh/i.test(m.name)) m.onBeforeCompile=fabric
      if(m.map){
        m.alphaMap=m.map
        m.map=null
        m.alphaMap.colorSpace=THREE.NoColorSpace
        m.alphaMap.anisotropy=8
        m.color.set(0xff4642)
        m.alphaTest=.36
        m.polygonOffset=true
        m.polygonOffsetFactor=-2
        m.polygonOffsetUnits=-2
      }
    })
    const bounds=new THREE.Box3().setFromObject(model)
    model.position.sub(bounds.getCenter(new THREE.Vector3()))
    if(boot){
      const scale=.72/bounds.getSize(new THREE.Vector3()).x
      model.scale.setScalar(scale)
      model.position.multiplyScalar(scale)
    }
    return model
  }
  scene.add(pivot,new THREE.HemisphereLight(0xeef6ff,0xb2c5e2,1.65))
  function light(x,y,z,color,power){
    const lamp=new THREE.DirectionalLight(color,power)
    lamp.position.set(x,y,z)
    scene.add(lamp)
  }
  light(-3,4,3,0xfff4e2,3.2)
  light(2,2,-2,0xd9eeff,5)
  light(2,0,2,0xffffff,.95)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let yaw=Math.PI-.48, pitch=.12, drag, request=0
  function render(t){
    pivot.rotation.set(pitch,yaw,0,'XYZ')
    pivot.position.y=reduced.matches ? 0 : .009*Math.sin(t*.00165)
    renderer.render(scene,camera)
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    renderer.setSize(w,h,false)
    camera.top=Math.max(.46,.435*h/w)
    camera.bottom=-camera.top
    camera.right=camera.top*w/h
    camera.left=-camera.right
    camera.updateProjectionMatrix()
    render(performance.now())
  }
  new ResizeObserver(resize).observe(host)
  host.append(renderer.domElement)
  resize()
  host.onpointerdown=e=>{
    if(e.button!==0)return
    host.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,yaw,pitch}
  }
  host.onpointermove=e=>{
    if(!drag)return
    yaw=drag.yaw+(e.clientX-drag.x)*.013
    pitch=THREE.MathUtils.clamp(drag.pitch+(e.clientY-drag.y)*.009,-1.25,1.25)
    if(reduced.matches)render(0)
  }
  host.onlostpointercapture=()=>drag=null
  host.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    yaw+=e.key==='ArrowLeft'?-.2:.2
    render(performance.now())
  }
  function tick(t){
    render(t)
    if(!reduced.matches)request=requestAnimationFrame(tick)
  }
  const cache=new Map()
  let pending
  function cancelDownload(){
    pending?.controller.abort()
    pending = undefined
  }
  async function display(id){
    if (pending?.id === id) return pending.promise
    cancelDownload()
    if (cache.has(id)) return cache.get(id)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 90000)
    const promise = decodeModel(id, controller.signal).then(model => {
      if (controller.signal.aborted) throw new DOMException('Model loading cancelled', 'AbortError')
      const prepared = prepare(model, id === 'renegade')
      cache.set(id, prepared)
      return prepared
    }).finally(() => {
      // If one segment failed, its sibling no longer has a consumer.
      controller.abort()
      clearTimeout(timeout)
      if (pending?.controller === controller) pending = undefined
    })
    pending = { id, controller, promise }
    return promise
  }
  function show(id,model){
    pivot.clear()
    pivot.add(model)
    yaw = id === 'renegade' ? -.45 : Math.PI - .48
    pitch = id === 'renegade' ? .23 : .12
    resize()
  }
  function animate(active){
    cancelAnimationFrame(request)
    if(active)tick(performance.now())
    renderer.domElement.hidden=!active
  }
  return {display,show,animate,cancelDownload}
}

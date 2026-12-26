import {
  BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, Scene,
  DirectionalLight, HemisphereLight, OrthographicCamera, WebGLRenderer
} from "three";

import type {MeshBuffers,TerrainBuffers} from "./province.worker";
import {orientalPearl} from "./orientalPearl";

export function createPiece(canvas:HTMLCanvasElement) {
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true});
  const scene=new Scene(), camera=new OrthographicCamera(-1,1,1,-1,.01,10);
  const mesh=new Mesh(new BufferGeometry(),new MeshStandardMaterial({vertexColors:true,roughness:.79,metalness:.14}));
  const sun=new DirectionalLight(0xffedd3,3.1),rim=new DirectionalLight(0xbadfff,1.35);
  sun.position.set(-3,2,-2);
  rim.position.set(2,1,-2);
  scene.add(mesh,sun,rim,new HemisphereLight(0xe0eeff,0x758291,1.15));
  const motion=matchMedia('(prefers-reduced-motion:no-preference)');
  const mobile=matchMedia('(max-width:959px),(pointer:coarse)');
  let tower:ReturnType<typeof orientalPearl>|undefined;
  const plate=canvas.parentElement!;
  let targetX=0,targetY=0,rx=0,ry=0,phase=0;
  const amplitude=25*Math.PI/180;
  let angle=0, swing=0;
  let fade:Animation|undefined;
  const cache=new Map<string,BufferGeometry>();
  const previews=new Map<string,BufferGeometry>();
  function cached(key:string,buffers:MeshBuffers){
    const pool=key.endsWith("-preview")?previews:cache;
    let geo=pool.get(key);
    if(!geo){
      geo=new BufferGeometry();
      geo.setAttribute("position",new BufferAttribute(buffers.position,3));
      geo.setAttribute("normal",new BufferAttribute(buffers.normal,3));
      geo.setAttribute("color",new BufferAttribute(buffers.color,3,true));
      geo.setIndex(new BufferAttribute(buffers.index,1));
    }
    pool.delete(key);
    pool.set(key,geo);
    if(cache.size>8){
      const oldest=cache.keys().next().value!;
      cache.get(oldest)!.dispose();
      cache.delete(oldest);
    }
    return geo;
  }
  let active="",resume=0;
  let lastSwitch=0,refine=0,slow=0;
  let visible=false,frame=0,last=0,pointer=-1,x=0,y=0,pitch=.77,hold=0;
  let pending: {code:string;buffers:TerrainBuffers}|undefined;
  function draw(now:number){
    frame=0;
    if(pending && visible && !document.hidden && fade?.playState!=="running"){
      const {code,buffers}=pending;
      pending=undefined;
      const entering=!!active && code!==active && motion.matches;
      fade?.cancel();
      fade=undefined;
      if(code!==active)swap(code,buffers);
      if(entering){
        fade=canvas.animate([
          {opacity:0,transform:"translateY(12%)"},
          {opacity:1,transform:"translateY(0)"}
        ],{duration:440,easing:"cubic-bezier(.2,.75,.25,1)"});
      }
    }
    if(!visible || document.hidden || !active)return;
    const spin=motion.matches && pointer===-1;
    // The idle drift is slow. Reserve full refresh rate for direct interaction.
    if(spin && now>hold && now-last<30 &&
      Math.abs(targetX-rx)+Math.abs(targetY-ry)<.001 &&
      canvas.parentElement!.dataset.ready===active){
      request();
      return;
    }
    const moving=mobile.matches && motion.matches;
    const dt=Math.min(50,now-last);
    const blend=1-Math.exp(-dt/72);
    rx=moving?rx+(targetX-rx)*blend:0;
    ry=moving?ry+(targetY-ry)*blend:0;
    if(moving && spin)phase+=dt*.00115;
    const lift=moving?Math.sin(phase):0;
    mesh.position.y=lift*.019;
    mesh.rotation.z=ry*.35;
    mesh.rotation.x=0;
    const shanghai=active==="310000";
    sun.position.set(-3+ry*6,(shanghai ? 3.2 : 1.35)+rx*3,shanghai ? 2 : -2);
    if(mobile.matches){
      plate.style.setProperty("--shadow-x",(-ry*52)+"px");
      plate.style.setProperty("--shadow-y",(rx*38+lift*2)+"px");
      plate.style.setProperty("--shadow-scale",String(1-lift*.07));
    }
    if(spin && now>hold){
      if(last>hold)slow=Math.max(0,Math.min(4,slow+(now-last>48?1:-1)));
      const elapsed=Math.max(0,now-Math.max(last,hold));
      swing+=2*Math.PI*(shanghai ? elapsed/16000 : Math.min(80,now-last)/36000);
    }
    mesh.rotation.y=angle+amplitude*Math.sin(swing)+ry;
    last=now;
    const elevation=Math.min(1.52,Math.max(.18,pitch+rx));
    camera.position.set(0,3*Math.sin(elevation),3*Math.cos(elevation));
    camera.lookAt(0,0,0);
    renderer.render(scene,camera);
    if(canvas.parentElement!.dataset.ready!==active)canvas.parentElement!.dataset.ready=active;
    if(spin){
      // While sweeping the list, spend the frame on the next selection,
      // not on a subpixel change in the departing model's rotation.
      const settling=Math.abs(targetX-rx)+Math.abs(targetY-ry)>.001;
      const wait=settling ? 0 : hold-performance.now();
      if(wait>0)resume=window.setTimeout(request,wait);
      else request();
    }
  }
  function request(){
    clearTimeout(resume);
    if(visible && !frame && !document.hidden)frame=requestAnimationFrame(draw);
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(devicePixelRatio,1.65);
    renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
    const half=Math.max(.58,.7*h/w);
    camera.top=half;camera.bottom=-half;
    camera.right=half*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();
    request();
  }
  new ResizeObserver(resize).observe(canvas);
  document.addEventListener('visibilitychange',request);
  motion.addEventListener('change',request);
  canvas.onpointerdown=e=>{
    if(e.button!==0 || e.pointerType==="touch" || mobile.matches)return;
    pointer=e.pointerId;x=e.clientX;y=e.clientY;canvas.setPointerCapture(pointer);
  };
  function rotate(dx:number,dy:number){
    angle+=dx;
    pitch=Math.min(1.45,Math.max(.24,pitch+dy));
    hold=performance.now()+1200;
    request();
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==pointer)return;
    rotate((e.clientX-x)*.012,(e.clientY-y)*.008);
    x=e.clientX;y=e.clientY;
  };
  canvas.onlostpointercapture=()=>{pointer=-1;request()};
  canvas.onkeydown=e=>{
    if(mobile.matches)return;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    rotate(e.key==='ArrowLeft'?-.18:e.key==='ArrowRight'?.18:0,e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0);
  };
  resize();
  return {
    tilt(pitch:number,yaw:number){
      targetX=pitch*Math.PI/180;
      targetY=yaw*Math.PI/180;
      request();
    },
    show(value:boolean){
      if(visible===value)return;
      visible=value;
      if(!visible){
        pending=undefined;
        fade?.cancel();
        fade=undefined;
        rx=ry=0;
        clearTimeout(resume);
        cancelAnimationFrame(frame);
        frame=0;
      } else {
        last=performance.now();
        request();
      }
    },
    set(code:string,buffers:TerrainBuffers){
      if((pending?.code ?? active)===code)return;
      if(code===active){
        pending=undefined;
        fade?.cancel();
        fade=undefined;
        request();
        return;
      }
      const firstRequest=!pending;
      pending={code,buffers};
      if(plate.dataset.ready && firstRequest && visible && motion.matches){
        const {opacity,transform}=getComputedStyle(canvas);
        fade?.cancel();
        fade=canvas.animate([{opacity,transform},{opacity:0,transform}],
          {duration:155,easing:"ease-out",fill:"forwards"});
        fade.onfinish=request;
      }
      request();
    }
  };
  function swap(code:string,buffers:TerrainBuffers){
      clearTimeout(refine);
      const now=performance.now();
      if(code==="310000"){
        tower??=orientalPearl();
        mesh.add(tower);
      }else if(tower?.parent===mesh)mesh.remove(tower);
      const sweeping=!mobile.matches && now-lastSwitch<245;
      const initialPreview=!active && !plate.hasAttribute("data-still");
      if(initialPreview || sweeping || (slow>=2 && (!mobile.matches || now-lastSwitch<180) && !cache.has(code))){
        mesh.geometry=cached(code+"-preview",buffers.preview);
        refine=window.setTimeout(()=>{
          mesh.geometry=cached(code,buffers.full);
          request();
        },!active ? 350 : sweeping ? 125 : 160);
      }else mesh.geometry=cached(code,buffers.full);
      lastSwitch=now;
      active=code;
      // On slow renderers leave headroom for the map lift before auto-rotation.
      hold=now+(slow>=2?600:210);
      angle=0;
      swing=Math.asin(-.21/amplitude);
      pitch=code==="310000" ? .64 : .77;
  }
}

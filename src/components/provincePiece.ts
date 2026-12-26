import {
  BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, Scene,
  DirectionalLight, HemisphereLight, OrthographicCamera, WebGLRenderer
} from "three";

import type {MeshBuffers,TerrainBuffers} from "./province.worker";
import {orientalPearl} from "./orientalPearl";
import {templeOfHeaven} from "./templeOfHeaven";
import {TianjinEye} from "./tianjinEye";
import {SuzhouGarden} from "./suzhouGarden";
import {WestLake} from "./westLake";
import {YellowCraneTower} from "./yellowCraneTower";
import {MountTai} from "./mountTai";
import {CantonTower} from "./cantonTower";
import {LongmenGrottoes} from "./longmenGrottoes";
import {ShanhaiPass} from "./shanhaiPass";
import {ShenyangPalace} from "./shenyangPalace";
import {HangingTemple} from "./hangingTemple";
import {TerracottaArmy} from "./terracottaArmy";
import {CrescentLake} from "./crescentLake";
import {QinghaiLake} from "./qinghaiLake";
import {PotalaPalace} from "./potalaPalace";
import {VictoriaHarbour} from "./victoriaHarbour";
import {lintong} from "./shaanxi";

function disposableModel(model:unknown){
  return model instanceof MountTai || model instanceof CantonTower ||
    model instanceof LongmenGrottoes || model instanceof ShanhaiPass || model instanceof ShenyangPalace ||
    model instanceof HangingTemple || model instanceof TerracottaArmy || model instanceof CrescentLake ||
    model instanceof QinghaiLake || model instanceof PotalaPalace || model instanceof VictoriaHarbour;
}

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
  const landmarks=new Map<string,ReturnType<typeof orientalPearl>>();
  let landmark:ReturnType<typeof orientalPearl>|undefined;
  const plate=canvas.parentElement!;
  let targetX=0,targetY=0,rx=0,ry=0,phase=0;
  let amplitude=25*Math.PI/180;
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
    sun.position.set(-3+ry*6,(landmark ? 3.2 : 1.35)+rx*3,landmark ? 2 : -2);
    if(mobile.matches){
      plate.style.setProperty("--shadow-x",(-ry*52)+"px");
      plate.style.setProperty("--shadow-y",(rx*38+lift*2)+"px");
      plate.style.setProperty("--shadow-scale",String(1-lift*.07));
    }
    if(spin && now>hold){
      if(last>hold)slow=Math.max(0,Math.min(4,slow+(now-last>48?1:-1)));
      const elapsed=Math.max(0,now-Math.max(last,hold));
      swing+=2*Math.PI*(landmark ? elapsed/16000 : Math.min(80,now-last)/36000);
    }
    mesh.rotation.y=angle+amplitude*Math.sin(swing)+ry;
    if(landmark instanceof HangingTemple){
      mesh.rotation.y=Math.max(angle-amplitude,Math.min(angle+amplitude,mesh.rotation.y));
      if(motion.matches && !pending)landmark.updateMist(now);
    }
    if(landmark instanceof LongmenGrottoes){
      mesh.rotation.y=Math.max(-amplitude,Math.min(amplitude,mesh.rotation.y));
      if(motion.matches && !pending)landmark.updateRiver(now);
    }
    if(landmark instanceof TianjinEye && motion.matches)landmark.updateWheel(now);
    if(landmark instanceof SuzhouGarden && motion.matches)landmark.updateReflection(now);
    if(landmark instanceof WestLake && motion.matches)landmark.updateLake(now);
    if(landmark instanceof YellowCraneTower && motion.matches)landmark.updateRiver(now);
    if(landmark instanceof CantonTower && motion.matches && !pending)landmark.updateTower(now);
    if(landmark instanceof ShanhaiPass && motion.matches && !pending)landmark.updateSea(now);
    if(landmark instanceof TerracottaArmy && motion.matches && !pending)landmark.updateLight(now);
    if(landmark instanceof CrescentLake && motion.matches && !pending)landmark.updateOasis(now);
    if(landmark instanceof QinghaiLake && motion.matches && !pending)landmark.updateLake(now);
    if(landmark instanceof PotalaPalace && motion.matches && !pending)landmark.updatePalace(now);
    if(landmark instanceof VictoriaHarbour && motion.matches && !pending)landmark.updateHarbour(now);
    last=now;
    const elevation=Math.min(landmark instanceof HangingTemple ? .44 :
      landmark instanceof LongmenGrottoes ? .58 : 1.52,Math.max(.18,pitch+rx));
    if(landmark instanceof TerracottaArmy){
      // Give the long north–south terrain extra headroom when tilted or dragged.
      const zoom=1.15-Math.min(.15,Math.max(0,elevation-.96)*.32+Math.abs(ry)*.18);
      if(camera.zoom!==zoom){
        camera.zoom=zoom;
        camera.updateProjectionMatrix();
      }
    }
    camera.position.set(0,3*Math.sin(elevation),3*Math.cos(elevation));
    camera.lookAt(0,0,0);
    if(landmark instanceof MountTai){
      landmark.faceCamera(mesh.quaternion,camera.quaternion);
      if(motion.matches && !pending)landmark.updateSky(now);
    }
    renderer.render(scene,camera);
    if(canvas.parentElement!.dataset.ready!==active)canvas.parentElement!.dataset.ready=active;
    const wheelMoving=landmark instanceof TianjinEye && motion.matches;
    if(spin || wheelMoving){
      // While sweeping the list, spend the frame on the next selection,
      // not on a subpixel change in the departing model's rotation.
      const settling=Math.abs(targetX-rx)+Math.abs(targetY-ry)>.001;
      const wait=settling || wheelMoving ? 0 : hold-performance.now();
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
  motion.addEventListener('change',()=>{
    if(!motion.matches && (disposableModel(landmark) ||
      pending?.code==="610000" || pending?.code==="140000" || pending?.code==="210000" || pending?.code==="130000" || pending?.code==="410000" ||
      pending?.code==="370000" || pending?.code==="440000" || pending?.code==="620000" ||
      pending?.code==="630000" || pending?.code==="540000" || pending?.code==="810000"))fade?.cancel();
    request();
  });
  canvas.onpointerdown=e=>{
    if(e.button!==0 || e.pointerType==="touch" || mobile.matches)return;
    pointer=e.pointerId;x=e.clientX;y=e.clientY;canvas.setPointerCapture(pointer);
  };
  function rotate(dx:number,dy:number){
    if(landmark instanceof LongmenGrottoes || landmark instanceof HangingTemple){
      swing=Math.asin(Math.max(-1,Math.min(1,(mesh.rotation.y-angle+dx)/amplitude)));
      pitch=Math.min(landmark instanceof HangingTemple ? .44 : .58,Math.max(.24,pitch+dy));
      hold=performance.now()+1200;
      request();
      return;
    }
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
      if(landmark)mesh.remove(landmark);
      if(disposableModel(landmark)){
        landmark.dispose();
        for(const [pool,key] of [[cache,active],[previews,active+"-preview"]] as const){
          pool.get(key)?.dispose();
          pool.delete(key);
        }
      }
      landmark=landmarks.get(code);
      if(!landmark){
        if(code==="310000")landmark=orientalPearl();
        if(code==="110000")landmark=templeOfHeaven();
        if(code==="120000")landmark=new TianjinEye();
        if(code==="320000")landmark=new SuzhouGarden();
        if(code==="330000")landmark=new WestLake();
        if(code==="420000")landmark=new YellowCraneTower();
        if(code==="370000")landmark=new MountTai();
        if(code==="440000")landmark=new CantonTower();
        if(code==="410000")landmark=new LongmenGrottoes();
        if(code==="130000")landmark=new ShanhaiPass(buffers.full);
        if(code==="210000")landmark=new ShenyangPalace();
        if(code==="140000")landmark=new HangingTemple();
        if(code==="610000")landmark=new TerracottaArmy();
        if(code==="620000")landmark=new CrescentLake();
        if(code==="630000")landmark=new QinghaiLake();
        if(code==="540000")landmark=new PotalaPalace();
        if(code==="810000")landmark=new VictoriaHarbour();
      }
      if(landmark){
        if(!disposableModel(landmark))landmarks.set(code,landmark);
        mesh.add(landmark);
      }
      const sweeping=!mobile.matches && now-lastSwitch<245;
      const initialPreview=!active && !plate.hasAttribute("data-still");
      if(landmark instanceof ShanhaiPass || landmark instanceof TerracottaArmy ||
        landmark instanceof CrescentLake || landmark instanceof QinghaiLake ||
        landmark instanceof PotalaPalace || landmark instanceof VictoriaHarbour)mesh.geometry=cached(code,buffers.full);
      else if(initialPreview || sweeping || (slow>=2 && (!mobile.matches || now-lastSwitch<180) && !cache.has(code))){
        mesh.geometry=cached(code+"-preview",buffers.preview);
        refine=window.setTimeout(()=>{
          mesh.geometry=cached(code,buffers.full);
          request();
        },!active ? 350 : sweeping ? 125 : 160);
      }else mesh.geometry=cached(code,buffers.full);
      lastSwitch=now;
      if(active==="610000" || active==="620000" || active==="630000" || active==="540000" || active==="810000"){
        camera.zoom=1;
        camera.updateProjectionMatrix();
      }
      active=code;
      // On slow renderers leave headroom for the map lift before auto-rotation.
      hold=now+(slow>=2?600:210);
      angle=code==="330000" ? Math.PI : 0;
      const narrowSwing=code==="120000" || code==="320000" || code==="330000" || code==="420000" || code==="370000" || code==="130000" || code==="210000";
      amplitude=(code==="440000" ? 20 : narrowSwing ? 15 : 25)*Math.PI/180;
      swing=narrowSwing || code==="440000" ? 0 : Math.asin(-.21/amplitude);
      pitch=code==="420000" ? .43 : code==="320000" || code==="370000" ? .51 : landmark ? .64 : .77;
      if(code==="440000")pitch=.49;
      if(code==="610000"){
        angle=-lintong.yaw;
        amplitude=12*Math.PI/180;
        swing=0;
        pitch=.96;
      }
      if(code==="210000")pitch=.94;
      if(code==="810000"){
        camera.zoom=1.21;
        camera.updateProjectionMatrix();
        angle=Math.PI-.16;
        pitch=.56;
        amplitude=12*Math.PI/180;
        swing=0;
      }
      if(code==="540000"){
        camera.zoom=1.20;
        camera.updateProjectionMatrix();
        pitch=.34;
        amplitude=12*Math.PI/180;
        swing=0;
      }
      if(code==="630000"){
        camera.zoom=1.2;
        camera.updateProjectionMatrix();
        pitch=.87;
        amplitude=15*Math.PI/180;
        swing=0;
      }
      if(code==="620000"){
        camera.zoom=1.21;
        camera.updateProjectionMatrix();
        pitch=.81;
        amplitude=12*Math.PI/180;
        swing=0;
      }
      if(code==="130000"){
        pitch=.61;
        angle=-.18;
      }
      if(code==="410000" || code==="140000"){
        pitch=code==="140000" ? .32 : .36;
        if(code==="140000")angle=-.4;
        amplitude=10*Math.PI/180;
        swing=0;
      }
  }
}

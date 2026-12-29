import {setupPhotoTilt} from "./photoTilt.mjs";
type Region = { code:string; name:string; d:string; box:number[] };
type Atlas = { regions:Region[]; lit:string[]; lines:string };
// Pins are editorial anchors on the projected drawing, not travel coordinates.
const pins:Record<string,[string,string,number,number]> = {
  330000:["浙江","Zhejiang",810,379], 310000:["上海","Shanghai",827,343],
  320000:["江苏","Jiangsu",774,314], 370000:["山东","Shandong",752,260],
  120000:["天津","Tianjin",737,216], 110000:["北京","Beijing",717,201],
  130000:["河北","Hebei",699,230], 210000:["辽宁","Liaoning",824,166],
  140000:["山西","Shanxi",658,246], 610000:["陕西","Shaanxi",604,302],
  620000:["甘肃","Gansu",390,208], 630000:["青海","Qinghai",359,279],
  540000:["西藏","Tibet",251,351], 510000:["四川","Sichuan",501,381],
  410000:["河南","Henan",689,310], 420000:["湖北","Hubei",678,362],
  440000:["广东","Guangdong",706,484], 810000:["香港","Hong Kong",717,502]
};
const namespace = "http://www.w3.org/2000/svg";
const motion = matchMedia("(prefers-reduced-motion:no-preference)");
let mounted=false;
export async function mountAtlas(screen: MediaQueryList) {
  if (mounted || !screen.matches) return;
  mounted=true;
  const host=document.querySelector<HTMLElement>(".journey")!;
  const globe=host.querySelector<HTMLElement>("[data-globe-root]")!;
  const panel=host.querySelector<HTMLElement>(".atlas")!;
  const entry=host.querySelector<HTMLButtonElement>(".atlas-open")!;
  const back=panel.querySelector<HTMLButtonElement>(".back")!;
  const fire=(event:string)=>globe.dispatchEvent(new Event("atlas-"+event));
  // Keep the secondary map out of the globe's critical loading path.
  if (!globe.dataset.homeReady) await new Promise<void>(resolve=>{
    const observer=new MutationObserver(()=>{
      if (globe.dataset.homeReady) { observer.disconnect();resolve(); }
    });
    observer.observe(globe,{attributes:true,attributeFilter:["data-home-ready"]});
  });
  const mobile=matchMedia("(max-width:959px),(pointer:coarse)");
  const snapshot=panel.querySelector<SVGImageElement>(".snapshot")!;
  const variant=mobile.matches ? "mobile" : "desktop";
  snapshot.setAttribute("href",`/data/atlas-snapshot-${variant}.webp`);
  const decoded=snapshot.decode?.().then(()=>true,()=>false) ?? Promise.resolve(false);
  let atlas:Atlas;
  try {
    const res=await fetch("/data/china-relief.json",{priority:"low"});
    if(!res.ok) throw Error(String(res.status));
    atlas=await res.json();
  } catch (e) {
    mounted=false;
    console.warn("China relief unavailable",e);
    return;
  }
  const svg=panel.querySelector<SVGSVGElement>(".relief")!;
  const flat=panel.querySelector(".flat")!;
  const faces=svg.querySelector(".faces")!;
  const sockets=svg.querySelector(".sockets")!;
  const dots=svg.querySelector(".points")!;
  const hits=document.createElementNS(namespace,"g");
  svg.append(hits);
  const defs=panel.querySelector("#districts")!;
  const layout=panel.querySelector<HTMLElement>(".layout")!;
  const nav=panel.querySelector("nav")!;
  // Both renderers use the same viewBox, including the bleed around the map.
  // Choose a base once, before exposing the entry, never halfway through a flight.
  let snapshotTimeout=0;
  const baked=await Promise.race([
    decoded,
    new Promise<boolean>(resolve=>{snapshotTimeout=window.setTimeout(()=>resolve(false),1800)})
  ]);
  clearTimeout(snapshotTimeout);
  if(baked)panel.classList.add("has-snapshot");
  else {
    snapshot.removeAttribute("href");
    panel.querySelector(".context")!.setAttribute("href","/data/atlas-context.svg");
  }
  const aside=panel.querySelector("aside")!;
  const title=panel.querySelector<HTMLButtonElement>(".name")!;
  const bar=panel.querySelector<HTMLElement>(".progress")!;
  function directory(open:boolean){
    aside.classList.toggle("directory",open);
    title.setAttribute("aria-expanded",String(open));
    nav.inert=mobile.matches && !open;
    tilt.show(!!current && !!piece && mobile.matches && !panel.inert && !open);
  }
  function adapt(){
    title.disabled=!mobile.matches;
    pieceCanvas.tabIndex=mobile.matches?-1:0;
    pieceCanvas.setAttribute("aria-label",mobile.matches?"省份立体地形，可开启体感转动":"省份立体地形，拖动鼠标或使用方向键旋转");
    directory(false);
    measureAnchors();
  }
  title.onclick=()=>directory(true);
  panel.querySelector<HTMLButtonElement>(".veil")!.onclick=()=>directory(false);
  const plate=panel.querySelector<HTMLElement>(".plate")!;
  const pieceCanvas=plate.querySelector("canvas")!;
  const stills=new Map<string,HTMLImageElement>();
  function prepareStill(code:string){
    let image=stills.get(code);
    if(!image){
      image=new Image();
      image.alt="";
      image.fetchPriority=code===current?"auto":"low";
      image.src=`/data/atlas-snapshot-${code}.webp`;
      stills.set(code,image);
    }
    return image;
  }
  function showStill(code:string){
    const image=prepareStill(code);
    const display=()=>{
      if(current!==code || plate.dataset.ready || plate.dataset.still===code)return;
      plate.append(image);
      plate.dataset.still=code;
    };
    if(image.complete && image.naturalWidth)display();
    else image.decode().then(display,()=>stills.delete(code));
  }
  let piece:ReturnType<typeof import("./provincePiece").createPiece>|undefined;
  const tilt=setupPhotoTilt(panel.querySelector(".motion-toggle"),plate,
    (pitch:number,yaw:number)=>piece?.tilt(pitch,yaw));
  const terrain=new Map<string,import("./province.worker").TerrainBuffers>();
  const requested=new Set<string>();
  let worker:Worker|undefined, warming=false, pieceFrame=0;
  let factory:typeof import("./provincePiece").createPiece|undefined;
  function requestPiece(code:string){
    if(!worker || requested.has(code))return;
    requested.add(code);
    return fetch("/data/relief/"+code+".bin",{priority:code===current?"high":"low"})
      .then(async res=>{
        if(!res.ok)throw Error(String(res.status));
        const grid=new Uint8Array(await res.arrayBuffer());
        worker?.postMessage({code,grid},[grid.buffer]);
      }).catch(error=>{
        requested.delete(code);
        console.warn("Terrain preview unavailable",error);
        queueNextPiece();
      });
  }
  function warmPieces(){
    if(warming || !current)return;
    warming=true;
    try {
      worker=new Worker(new URL("./province.worker.ts",import.meta.url),{type:"module"});
    }catch(error){console.warn("Terrain worker unavailable",error);return}
    worker.onerror=()=>{
      worker?.terminate();
      worker=undefined;
      console.warn("Terrain worker unavailable, retaining province outlines");
    };
    worker.onmessage=({data})=>{
      if(data.error){
        requested.delete(data.code);
        console.warn(data.error);
        queueNextPiece();
        return;
      }
      terrain.set(data.code,data.buffers);
      if(current===data.code)updatePiece();
      else queueNextPiece();
      if(terrain.size===atlas.lit.length){worker?.terminate();worker=undefined}
    };
    import("./provincePiece").then(module=>{factory=module.createPiece;updatePiece()})
      .catch(error=>console.warn("Terrain preview unavailable",error));
    void requestPiece(current);
  }
  // Keep just one background mesh in flight. Wait for the worker to return
  // its buffers before scheduling another, and stop when leaving the atlas.
  let nextPieceTimer=0;
  const backgroundQueue=[...atlas.lit];
  function queueNextPiece(){
    clearTimeout(nextPieceTimer);
    if(!worker || panel.inert || transition)return;
    nextPieceTimer=window.setTimeout(()=>{
      if(panel.inert || transition || !worker)return;
      if(requested.size>terrain.size)return;
      while(backgroundQueue.length){
        const next=backgroundQueue.shift()!;
        if(requested.has(next))continue;
        loadRelief(nodes.get(next)!);
        prepareStill(next);
        void requestPiece(next);
        break;
      }
    },250);
  }
  function updatePiece(){
    tilt.show(!!current && !!piece && mobile.matches && !panel.inert && !aside.classList.contains("directory"));
    if(!current || !screen.matches || panel.inert){
      piece?.show(false);
      return;
    }
    warmPieces();
    void requestPiece(current);
    queueNextPiece();
    // The current model's still is already visible. Build the WebGL scene
    // after the lift so shader compilation cannot stall the map animation.
    if(moving.size)return;
    const buffers=terrain.get(current);
    if(piece && buffers){
      piece.show(true);
      piece.set(current,buffers);
      return;
    }
    if(pieceFrame || !factory || !buffers)return;
    pieceFrame=requestAnimationFrame(()=>{
      pieceFrame=0;
      if(panel.inert || moving.size || !factory)return;
      const buffers=terrain.get(current);
      if(!buffers)return;
      try {
        piece??=factory(pieceCanvas);
        piece.set(current,buffers);
        tilt.show(mobile.matches && !aside.classList.contains("directory"));
        piece.show(true);
      }catch(error){factory=undefined;console.warn("Terrain preview unavailable",error)}
    });
  }
  const engraving=plate.querySelector("path")!;
  const line=panel.querySelector(".leader path")!;
  const end=panel.querySelector(".leader circle")!;
  type Tile={region:Region;face:SVGGElement;warm:SVGGElement;dot:SVGCircleElement;button:HTMLButtonElement;
    hit:SVGGElement;liftedHit:SVGUseElement;path:SVGPathElement;
    socket?:SVGUseElement;rise:number;velocity:number};
  const nodes=new Map<string,Tile>();
  const moving=new Set<Tile>();
  let lifted:Tile|undefined;
  let firstLift=true;
  let current="", pinned="410000";
  const anchors=new Map<string,{x:number;y:number}>();
  let liftX=0,liftY=0,origin={x:0,y:0},target={x:0,y:0};
  let lineFrom=origin,lineTime=0,frameTime=0,liftFrame=0;
  function drawLeader(){
    const anchor=anchors.get(current);
    if(!anchor)return;
    const rise=nodes.get(current)!.rise;
    const k=1-(1-Math.min(1,lineTime/215))**3;
    origin={
      x:lineFrom.x+(anchor.x+liftX*rise-lineFrom.x)*k,
      y:lineFrom.y+(anchor.y+liftY*rise-lineFrom.y)*k
    };
    const elbow=Math.max(origin.x+12,target.x-38);
    line.setAttribute("d",mobile.matches && matchMedia("(orientation:portrait)").matches
      ? `M${origin.x} ${origin.y} V${Math.max(origin.y,target.y-38)} L${target.x} ${target.y-8} V${target.y}`
      : `M${origin.x} ${origin.y} H${elbow-20} L${elbow} ${target.y} H${target.x}`);
    end.setAttribute("cx",String(target.x));end.setAttribute("cy",String(target.y));
  }
  function measureAnchors() {
    const matrix=svg.getScreenCTM();
    if (!matrix || !layout.offsetWidth) return;
    const rect=layout.getBoundingClientRect(), card=plate.getBoundingClientRect();
    const scale=rect.width/layout.offsetWidth;
    target={x:(card.left-rect.left)/scale,y:(card.bottom-rect.top)/scale-15};
    if(mobile.matches)target=matchMedia("(orientation:portrait)").matches?
      {x:rect.width/scale/2,y:(card.top-rect.top)/scale+5}:
      {x:(card.left-rect.left)/scale,y:(card.top+card.height/2-rect.top)/scale};
    liftX=-10*matrix.c/scale;
    liftY=-10*matrix.d/scale;
    for(const code of atlas.lit){
      const [,,x,y]=pins[code];
      const pos=new DOMPoint(x,y).matrixTransform(matrix);
      anchors.set(code,{x:(pos.x-rect.left)/scale,y:(pos.y-rect.top)/scale});
    }
    drawLeader();
  }

  // Reordering SVG siblings resets CSS transitions. Keep the physical state
  // outside the DOM so a reversal starts at the current height and velocity.
  function stepLift(now:number){
    liftFrame=0;
    const wasMoving=moving.size>0;
    const dt=Math.max(0,Math.min(40,now-frameTime));
    frameTime=now;
    for(const tile of moving){
      const goal=tile===lifted?1:0;
      const error=tile.rise-goal;
      const seconds=dt/1000,omega=13;
      const decay=Math.exp(-omega*seconds);
      const slope=tile.velocity+omega*error;
      tile.rise=goal+(error+slope*seconds)*decay;
      tile.velocity=(tile.velocity-omega*slope*seconds)*decay;
      if(!motion.matches || (Math.abs(goal-tile.rise)<.004 && Math.abs(tile.velocity)<.05)){
        tile.rise=goal;
        tile.velocity=0;
        moving.delete(tile);
        if(!goal)tile.face.classList.remove("raised");
      }
      const transform=`translateY(${-10*tile.rise}px)`;
      tile.face.style.transform=tile.dot.style.transform=tile.liftedHit.style.transform=transform;
      tile.warm.style.opacity=String(tile.rise);
      // The baked surface already contains this province. Blend out the
      // duplicate face over the last 3px, before hiding its SVG children.
      if(baked){
        const t=Math.min(1,Math.max(0,tile.rise/.3));
        const opacity=String(t*t*(3-2*t));
        tile.face.style.opacity=tile.rise===0 && !goal ? "" : opacity;
        // Cover the stationary relief in the snapshot, including its pale edge.
        // Keep the cover behind all moving faces during a rapid selection change.
        if(tile.socket){
          tile.socket.style.opacity=opacity;
          if(!goal && tile.rise===0){
            tile.socket.remove();
            tile.socket=undefined;
          }
        }
      }
    }
    lineTime=motion.matches?lineTime+dt:215;
    drawLeader();
    if(moving.size || lineTime<215)liftFrame=requestAnimationFrame(stepLift);
    if(wasMoving && !moving.size && current)updatePiece();
  }
  function loadRelief(tile:Tile){
    const images=Array.from(tile.face.querySelectorAll("image"));
    for(const image of images){
      if(!image.hasAttribute("href"))image.setAttribute("href","/data/relief/"+tile.region.code+".webp");
    }
    return images;
  }
  function animateLift(){
    if(liftFrame || transition)return;
    frameTime=performance.now();
    stepLift(frameTime);
  }
  function lift(tile:Tile|undefined,previous?:Tile){
    lineFrom=origin;
    lineTime=previous?0:215;
    if(lifted)moving.add(lifted);
    lifted=undefined;
    if(!tile){
      animateLift();
      return;
    }
    // Start the lift with the vector face while the relief images load.
    loadRelief(tile);
    lifted=tile;
    // Only the initial map pose starts raised. A cleared map has no previous tile either.
    if(firstLift){
      tile.rise=1;
      firstLift=false;
    }
    if(baked && !tile.socket){
      tile.socket=document.createElementNS(namespace,"use");
      tile.socket.setAttribute("href","#land-"+tile.region.code);
      tile.socket.style.opacity="0";
      sockets.append(tile.socket);
    }
    tile.face.classList.add("raised");
    moving.add(tile);
    animateLift();
  }
  function select(code:string) {
    if(code===current)return;
    piece?.show(false);
    plate.querySelector("img")?.remove();
    delete plate.dataset.still;
    delete plate.dataset.ready;
    const previous=nodes.get(current);
    const tile=nodes.get(code);
    previous?.face.classList.remove("selected");
    previous?.dot.classList.remove("selected");
    previous?.button.setAttribute("aria-pressed","false");
    current=code;
    plate.style.visibility=leader.style.visibility=bar.style.visibility=tile?"":"hidden";
    if(!tile){
      title.querySelector("strong")!.textContent="China";
      title.querySelector("span")!.textContent="选择省份";
      updatePiece();
      lift(undefined,previous);
      return;
    }
    const {region,face,dot,button}=tile;
    bar.style.setProperty("--step",900*atlas.lit.indexOf(code)/(atlas.lit.length-1)+"%");
    faces.append(face);
    hits.append(tile.hit);
    face.classList.add("selected"); dot.classList.add("selected");
    button.setAttribute("aria-pressed","true");
    const [cn,en]=pins[code];
    panel.querySelector(".name strong")!.textContent=en;
    panel.querySelector(".name span")!.textContent=cn;
    const [x,y,w,h]=region.box;
    const scale=Math.min(285/w,136/h);
    engraving.setAttribute("d",region.d);
    engraving.setAttribute("transform",`scale(${scale}) translate(${-x-w/2} ${-y-h/2})`);
    showStill(code);
    lift(tile,previous);
    if(moving.size)updatePiece();
  }
  function preview(el:Element,code:string){
    el.addEventListener("pointerenter",()=>{
      if(panel.inert || mobile.matches)return;
      const tile=nodes.get(code)!;
      loadRelief(tile);
      tile.face.classList.add("hovered");
      tile.dot.classList.add("hovered");
    });
    el.addEventListener("pointerleave",()=>{
      const tile=nodes.get(code)!;
      tile.face.classList.remove("hovered");
      tile.dot.classList.remove("hovered");
    });
    el.addEventListener("click",event=>{event.stopPropagation();pinned=code;select(code);directory(false)});
  }
  for (const region of atlas.regions){
    if(baked && !atlas.lit.includes(region.code))continue;
    const path=document.createElementNS(namespace,"path");
    path.id="land-"+region.code;
    path.setAttribute("d",region.d);
    path.setAttribute("fill-rule","evenodd");
    defs.append(path);
    const face=document.createElementNS(namespace,"g");
    const use=document.createElementNS(namespace,"use");
    use.setAttribute("href","#"+path.id);
    const grain=use.cloneNode() as SVGUseElement;
    grain.setAttribute("fill","url(#etch)");grain.setAttribute("stroke","none");
    face.classList.add("region");
    if(!atlas.lit.includes(region.code)){
      face.append(use,grain);
      flat.append(face);
      continue;
    }
    faces.append(face);
    const [cn,en,x,y]=pins[region.code];
    face.classList.add("lit");
    const [left,top,width,height]=region.box;
    const extra=12*Math.max(width*.8,height)/180;
    const terrain=document.createElementNS(namespace,"image");
    // The relief texture has extra pixels above peaks. Use the same boundary
    // for the static map, lifted face and hit test, including coastal islands.
    const clip=document.createElementNS(namespace,"clipPath");
    clip.id="clip-"+region.code;
    path.setAttribute("clip-rule","evenodd");
    clip.append(use.cloneNode());
    svg.querySelector("defs")!.append(clip);
    terrain.setAttribute("clip-path",`url(#${clip.id})`);
    if(!baked)terrain.setAttribute("href","/data/relief/"+region.code+".webp");
    terrain.setAttribute("x",String(left));
    terrain.setAttribute("y",String(top-extra));
    terrain.setAttribute("width",String(width));
    terrain.setAttribute("height",String(height+extra));
    terrain.setAttribute("preserveAspectRatio","none");
    const edge=use.cloneNode() as SVGUseElement;
    edge.setAttribute("fill","none");
    // Crossfade the warm relief and its shadow with the same lift curve.
    const warm=document.createElementNS(namespace,"g");
    warm.classList.add("sunlit");
    warm.append(use.cloneNode(),terrain.cloneNode(),edge.cloneNode());
    face.replaceChildren(use,terrain,edge,warm);
    const dot=document.createElementNS(namespace,"circle");
    dot.setAttribute("cx",String(x));dot.setAttribute("cy",String(y));dot.setAttribute("r","2.75");
    if(Math.min(width,height)<32){
      dot.classList.add("compact");
      dot.setAttribute("r",height<10?"1.2":"1.9");
    }
    dots.append(dot);
    const button=document.createElement("button");
    button.type="button";button.textContent=cn;button.title=en;
    button.dataset.province=region.code;
    button.setAttribute("aria-pressed","false");
    // Keep the exposed socket clickable as well as the elevated silhouette.
    const hit=document.createElementNS(namespace,"g");
    const liftedHit=use.cloneNode() as SVGUseElement;
    hit.dataset.code=region.code;
    hit.setAttribute("fill","transparent");
    hit.setAttribute("stroke","none");
    hit.style.cursor="pointer";
    hit.append(use.cloneNode(),liftedHit);
    hits.append(hit);
    nodes.set(region.code,{region,face,warm,dot,button,hit,liftedHit,path,rise:0,velocity:0});
    preview(hit,region.code);
    preview(button,region.code);
  }
  for(const code of atlas.lit)nav.append(nodes.get(code)!.button);
  if(!baked)panel.querySelectorAll(".limits").forEach(path=>path.setAttribute("d",atlas.lines));
  layout.addEventListener("pointerleave",()=>{if(!mobile.matches && !panel.inert)select(pinned)});
  const sizes=new ResizeObserver(measureAnchors);
  sizes.observe(layout);sizes.observe(plate);

  const header=document.querySelector<HTMLElement>("header.site-header")!;
  const canvas=globe.querySelector<HTMLElement>("[data-globe-canvas]")!;
  const worldUI=globe.querySelectorAll<HTMLElement>(".overlay,.country-drawer,.map-actions,.dock");
  const atlasUI=panel.querySelectorAll<HTMLElement>(".terrain header,.back,aside");
  const leader=panel.querySelector<SVGSVGElement>(".leader")!;
  let aimX=0,aimY=0;
  function alignCamera(){
    // The relief is left of centre on desktop and above centre on a phone.
    // Use the projection's centre in the stage's local coordinate system.
    const map=svg.getBoundingClientRect(),box=layout.getBoundingClientRect();
    if(!box.width || !box.height)return;
    const x=(map.left+map.width/2-box.left)/box.width;
    const y=(map.top+map.height/2-box.top)/box.height;
    layout.style.transformOrigin=`${100*x}% ${100*y}%`;
    aimX=(x-.5)*100*layout.offsetWidth/globe.offsetWidth;
    aimY=(y-.5)*100*layout.offsetHeight/globe.offsetHeight;
  }
  const clamp=(v:number)=>Math.min(1,Math.max(0,v));
  const ease=(v:number)=>v*v*(3-2*v);
  let frame=0, settleTimer=0, lightTimer=0, covered=false;
  let focusPoint:{dx:number;dy:number}|undefined;
  let transition:{tracks:Animation[];to:number;duration:number;position:(t:number)=>number}|undefined;
  function cover(value:boolean){
    if(value===covered)return;
    covered=value;
    globe.toggleAttribute("data-atlas-covered",value);
    fire("visibility");
  }
  function pose(p:number){
    const k=motion.matches?p:Number(p>=.5);
    const span=(a:number,b:number)=>ease(clamp((k-a)/(b-a)));
    const reveal=span(.28,.84);
    const push=span(0,.92);
    const scale=1+(focusPoint ? .72 : .34)*push;
    const limit=(scale-1)*50;
    const offset=(centre:number,shift:number)=>Math.max(-limit,Math.min(limit,
      (centre+shift*scale)*push));
    const x=offset(aimX,focusPoint?.dx??0),y=offset(aimY,focusPoint?.dy??0);
    return {
      globe:1-span(.54,.9),
      entry:1-span(0,.2),
      details:span(.59,.975),
      leader:span(.78,.985),
      reveal,
      lift:`scale(${.86+.14*span(.12,1)})`,
      zoom:`translate3d(${x}%,${y}%,0) scale(${scale})`
    };
  }
  function paint(){
    frame=0;
    if(transition)return;
    const on=screen.matches;
    const p=on?clamp((window.scrollY-host.offsetTop+header.offsetHeight)/globe.offsetHeight):0;
    if(!p)focusPoint=undefined;
    const view=pose(p);
    panel.classList.toggle("lit-up",p>.48);
    globe.style.opacity=on?String(view.globe):"";
    entry.style.opacity=String(view.entry);
    panel.style.opacity=String(view.reveal);
    layout.style.transform=p===1?"":view.lift;
    canvas.style.transform=p>0 && p<1?view.zoom:"";
    worldUI.forEach(el=>el.style.opacity=p===0?"":String(view.entry));
    atlasUI.forEach(el=>el.style.opacity=p===1?"":String(view.details));
    entry.inert=p>.15;
    globe.inert=p>=.5;
    panel.inert=p<.5;
    if(!panel.inert && !liftFrame && (moving.size || lineTime<215)){
      frameTime=performance.now();
      liftFrame=requestAnimationFrame(stepLift);
    }
    void updatePiece();
    cover(!!focusPoint || p>=.5);
  }
  function schedule(){
    if(transition)return;
    if(!frame)frame=requestAnimationFrame(paint);
    clearTimeout(settleTimer);
    if(screen.matches && motion.matches) {
      settleTimer=window.setTimeout(()=>{
        const p=window.scrollY/globe.offsetHeight;
        if(p>0 && p<.999) travel(p>=.5,true);
      },220);
    }
  }
  function commit(y:number){
    const current=transition;
    transition=undefined;
    clearTimeout(lightTimer);
    window.scrollTo({top:y,behavior:"instant"});
    paint();
    current?.tracks.forEach(a=>a.cancel());
  }
  function progress(){
    if(!transition)return 0;
    const {tracks,duration}=transition;
    return clamp(Number(tracks[0].currentTime)/duration);
  }
  function cancel(){
    clearTimeout(settleTimer);
    if(!transition)return;
    commit(transition.position(progress()));
  }
  const turnaround=(distance:number)=>Math.round(240+730*Math.sqrt(clamp(distance)));
  const atlasStop=(height:number)=>height+Math.max(0,height+header.offsetHeight-innerHeight);
  function cameraEvent(toAtlas:boolean){
    const event=toAtlas?"open":"reset";
    if(!transition)return fire(event);
    const p=clamp(transition.position(progress())/globe.offsetHeight);
    const duration=turnaround(toAtlas?1-p:p);
    // Finish the live camera move before the map covers and pauses WebGL.
    return globe.dispatchEvent(new CustomEvent("atlas-"+event,{detail:{duration:Math.max(180,duration-80)}}));
  }
  function travel(toAtlas:boolean,settling=false) {
    if(transition && !!transition.to===toAtlas)return;
    clearTimeout(settleTimer);
    clearTimeout(lightTimer);
    const previous=transition;
    const t=progress();
    // On short desktops the page scrolls extra pixels to clear the header.
    // Keep those pixels out of the easing curve in both directions.
    const height=globe.offsetHeight;
    const from=previous?previous.position(t):Math.min(height,window.scrollY);
    const speed=previous?(from-previous.position(Math.max(0,t-.01)))/(.01*previous.duration):0;
    const to=toAtlas?height:0;
    const distance=clamp(Math.abs(to-from)/height);
    const snapshotDuration=mobile.matches ? 1100 : 1300;
    const duration=settling?420:previous?turnaround(distance):focusPoint?snapshotDuration:
      toAtlas?(mobile.matches?1510:1660):1330;
    // Carry a little momentum through a reversal without scrolling the sticky
    // stage or flashing either endpoint for a single frame.
    const position=(k:number)=>from+(to-from)*ease(k)+speed*duration*k*(1-k)**8;
    const finish=()=>{
      const finalHeight=globe.offsetHeight;
      commit(toAtlas ? atlasStop(finalHeight) : 0);
      if(!settling)(toAtlas?back:entry).focus({preventScroll:true});
    };
    if(!motion.matches || distance<.001)return finish();
    if(!previous)alignCamera();
    cover(!!focusPoint || (settling && toAtlas));
    globe.inert=panel.inert=entry.inert=true;
    piece?.show(false);
    tilt.show(false);
    cancelAnimationFrame(liftFrame);
    liftFrame=0;
    // The stage stays sticky. Commit the scroll position only once, after compositing.
    const samples=Array.from({length:61},(_,i)=>pose(clamp(position(i/60)/height)));
    const timing={duration,fill:"both" as const};
    const tracks=[
      globe.animate(samples.map(v=>({opacity:v.globe})),timing),
      entry.animate(samples.map(v=>({opacity:v.entry})),timing),
      panel.animate(samples.map(v=>({opacity:v.reveal})),timing),
      layout.animate(samples.map(v=>({transform:v.lift})),timing)
    ];
    tracks.push(canvas.animate(samples.map(v=>({transform:v.zoom})),timing));
    tracks.push(leader.animate(samples.map(v=>({opacity:v.leader})),timing));
    // Keep the filtered relief static inside its composited layer during travel.
    worldUI.forEach(el=>tracks.push(el.animate(samples.map(v=>({opacity:v.entry})),timing)));
    atlasUI.forEach(el=>tracks.push(el.animate(samples.map(v=>({opacity:v.details})),timing)));
    transition={tracks,to,duration,position};
    previous?.tracks.forEach(track=>track.cancel());
    // Start the leader clock when the browser actually starts compositing.
    // Reversals can replace or cancel the tracks before their first frame.
    const crossing=samples.findIndex(v=>(v.reveal>=.33)===toAtlas);
    tracks[0].ready.then(()=>{
      if(transition?.tracks!==tracks || crossing<0)return;
      const delay=duration*(crossing/60-progress());
      lightTimer=window.setTimeout(()=>panel.classList.toggle("lit-up",toAtlas),Math.max(0,delay));
    },()=>{}); // A pending animation rejects ready when cancelled.
    tracks[0].onfinish=()=>{if(transition?.tracks===tracks)finish()};
  }
  function leave(){
    if(transition?.to===0)return;
    cameraEvent(false);travel(false);
  }
  function enter(){
    if(transition?.to)return;
    if(transition && focusPoint)travel(true);
    else cameraEvent(true);
  }
  entry.onclick=enter;
  back.onclick=leave;
  function nextRegion(step:number){
    const codes=atlas.lit;
    const index=current?codes.indexOf(current):(step>0?-1:0);
    pinned=codes[(index+step+codes.length)%codes.length];
    select(pinned);
  }
  panel.querySelector<HTMLButtonElement>(".prev")!.onclick=()=>nextRegion(-1);
  panel.querySelector<HTMLButtonElement>(".next")!.onclick=()=>nextRegion(1);
  let swipe:{x:number;y:number;time:number;horizontal:boolean}|undefined;
  host.addEventListener("touchstart",e=>{
    swipe=undefined;
    const el=e.target as Element;
    if(!mobile.matches || e.touches.length!==1 || aside.classList.contains("directory") ||
      (globe.contains(el) && (globe.hasAttribute("data-map-interactive") || globe.hasAttribute("data-country-scene"))) ||
      el.closest(".country-drawer,.map-control-row,.dock,dialog"))return;
    const touch=e.touches[0];
    swipe={x:touch.clientX,y:touch.clientY,time:performance.now(),horizontal:!!el.closest(".switch")};
  },{passive:true});
  function moveSwipe(e:TouchEvent){
    if(!swipe)return;
    if(e.touches.length!==1){swipe=undefined;return}
    const dy=e.touches[0].clientY-swipe.y;
    if(swipe.horizontal || transition || window.scrollY<=1 ||
      (dy>0 && window.scrollY<=globe.offsetHeight+2)){
      if(e.cancelable)e.preventDefault();
    }else swipe=undefined;
  }
  // Leave list scrolling entirely on the browser's native scroll path.
  function syncSwipeListener(){
    host.removeEventListener("touchmove",moveSwipe);
    swipe=undefined;
    if(!globe.querySelector(".country-drawer.is-open")){
      host.addEventListener("touchmove",moveSwipe,{passive:false});
    }
  }
  globe.addEventListener("country-sheet-change",syncSwipeListener);
  syncSwipeListener();
  host.addEventListener("touchcancel",()=>{swipe=undefined});
  host.addEventListener("touchend",e=>{
    if(!swipe)return;
    const {x,y,time,horizontal}=swipe;swipe=undefined;
    const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;
    if(horizontal){
      if(Math.abs(dx)>26 && Math.abs(dx)>Math.abs(dy)){
        e.preventDefault();nextRegion(dx<0?1:-1);
      }
      return;
    }
    const fast=Math.abs(dy)/(performance.now()-time)>.65;
    if(Math.abs(dy)>Math.max(55,globe.offsetHeight*(fast ? .095 : .14)) && Math.abs(dy)>Math.abs(dx)){
      e.preventDefault();
      if(dy<0)enter();else leave();
    }else if(!transition && motion.matches && Math.abs(dy)>16 && Math.abs(dy)>Math.abs(dx)){
      (panel.inert?globe:panel).animate([{translate:"0 0"},{translate:`0 ${Math.sign(dy)*6}px`,offset:.28},{translate:"0 0"}],{duration:260,easing:"ease-out"});
    }
  },{passive:false});
  panel.addEventListener("click",event=>{
    if(panel.inert || transition || (event.target as Element).closest("button,nav,.plate,.switch"))return;
    pinned="";
    select(pinned);
  });
  // Keep subpixel pointer coordinates: a click can be rounded to the other
  // side of a coastline, or snapped to a nearby control on touch screens.
  let contact:DOMPoint|undefined;
  panel.addEventListener("pointerdown",event=>{
    contact=new DOMPoint(event.clientX,event.clientY);
  },true);
  svg.addEventListener("click",event=>{
    if(!contact || panel.inert || transition)return;
    const matrix=svg.getScreenCTM();
    if(!matrix)return;
    const point=contact.matrixTransform(matrix.inverse());
    contact=undefined;
    event.stopPropagation();
    pinned="";
    for(const hit of Array.from(hits.children).reverse()){
      const id=hit.getAttribute("data-code")!;
      const tile=nodes.get(id)!;
      if(tile.path.isPointInFill(point) ||
         (tile.rise>0 && tile.path.isPointInFill(new DOMPoint(point.x,point.y+10*tile.rise)))){
        pinned=id;
        break;
      }
    }
    select(pinned);
  },true);
  globe.addEventListener("atlas-enter",e=>{
    focusPoint=(e as CustomEvent).detail;
    travel(true);
  });
  globe.addEventListener("atlas-cancel",cancel);
  function interrupt(){
    if(transition){cancel();schedule()}
  }
  // Accumulate a deliberate gesture at either stop. Keep native scrolling for
  // nested lists, the credits, and the globe's own zoom modifier.
  let burst=0,lastWheel=0;
  window.addEventListener("wheel",e=>{
    if(!screen.matches || e.ctrlKey || e.metaKey || e.defaultPrevented ||
      !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY) ||
      document.querySelector("dialog[open]") || !host.contains(e.target as Node))return;
    for(let node=e.target as HTMLElement;node && node!==host;node=node.parentElement!){
      if(node.scrollHeight>node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))return;
    }
    const y=window.scrollY,h=globe.offsetHeight;
    const bottom=atlasStop(h);
    const down=e.deltaY>0;
    if(!transition && !(down && y<=1 || !down && y>=h-2 && y<=bottom+2))return;
    e.preventDefault();
    e.stopPropagation();
    const now=performance.now();
    if(transition && !!transition.to===down){burst=0;return}
    if(now-lastWheel>360 || Math.sign(burst)!==Math.sign(e.deltaY))burst=0;
    lastWheel=now;
    burst+=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?h:1);
    // One desktop notch (typically 100–120px or three lines) should work.
    // Keep accumulating small trackpad deltas to reject incidental movement.
    if(Math.abs(burst)<(mobile.matches?190:90))return;
    burst=0;
    if(down)enter();else leave();
  },{passive:false,capture:true});
  window.addEventListener("pointerdown",e=>{
    if(!host.contains(e.target as Node))interrupt();
  },{passive:true});
  window.addEventListener("keydown",e=>{
    if(!screen.matches)return;
    if(e.key==="Escape" && aside.classList.contains("directory")){directory(false);title.focus();return}
    if(e.key==="Escape" && (!panel.inert || transition?.to) && !document.querySelector("dialog[open]")){
      e.preventDefault();leave();
    }else if(transition && ["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(e.key)){
      e.preventDefault();
      if(["ArrowUp","PageUp","Home"].includes(e.key) || e.key===" " && e.shiftKey)leave();
      else enter();
    }
  },true);
  window.addEventListener("scroll",schedule,{passive:true});
  let viewportWidth=innerWidth;
  let lastStop=atlasStop(globe.offsetHeight);
  window.addEventListener("resize",()=>{
    if(transition && mobile.matches && viewportWidth===innerWidth)return;
    const keepAtlas=transition ? transition.to :
      !panel.inert && (mobile.matches || window.scrollY<=lastStop+2);
    viewportWidth=innerWidth;
    lastStop=atlasStop(globe.offsetHeight);
    if(keepAtlas)commit(lastStop);
    else if(transition)commit(0);
    else schedule();
  });
  function sync(){
    cancel();
    host.toggleAttribute("data-atlas",screen.matches);
    entry.hidden=panel.hidden=!screen.matches;
    paint();
    if(screen.matches){select(pinned);measureAnchors()}
  }
  screen.addEventListener("change",sync);
  mobile.addEventListener("change",adapt);
  sync();
  adapt();
  // Prepare only the initial mesh during idle time. An immediate swipe can
  // use the baked map and outline before the 3D preview is available.
  const prepare=()=>{
    if(!transition && !document.hidden && screen.matches)warmPieces();
  };
  if(window.requestIdleCallback)window.requestIdleCallback(prepare);
  else window.setTimeout(prepare,2500);
}

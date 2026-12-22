// node scripts/prepare-relief-terrain.mjs  (raw Terrarium tiles cached under .astro)
import sharp from 'sharp';
import {geoConicEqualArea} from 'd3-geo';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const atlas=JSON.parse(readFileSync('public/data/china-relief.json'));
const project=geoConicEqualArea().rotate([-105,0]).center([0,36]).parallels([25,47]).scale(1190).translate([540,350]);
const out='public/data/relief';
mkdirSync(out,{recursive:true});
mkdirSync('.astro/dem',{recursive:true});
const tiles=new Map(), jobs=[];
for(const {code,d,box:[x,y,w,h]} of atlas.regions){
  if(!atlas.lit.includes(code))continue;
  const span=Math.max(w,h/.8), z=span<15?10:span<40?9:span<115?8:7;
  const factor=Math.ceil(span/145);
  const width=factor*Math.round(180*w/span),height=factor*Math.round(180*h/.8/span);
  const mask=await sharp(Buffer.from(`<svg width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="${d}" fill-rule="evenodd"/></svg>`)).extractChannel('alpha').raw().toBuffer();
  const points=Array.from(mask,(alpha,i)=>{
    if(alpha<115)return null;
    const [lon,lat]=project.invert([x+(i%width+.5)*w/width,(y+(Math.floor(i/width)+.5)*h/height)/.8]);
    const u=(lon+180)/360*2**z,v=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z;
    const key=[z,Math.floor(u),Math.floor(v)].join('/');
    tiles.set(key,null);
    return [key,3*((Math.floor(v*256)%256)*256+Math.floor(u*256)%256)];
  });
  jobs.push({code,width,height,points,factor});
}
const queue=[...tiles.keys()];
console.log(queue.length,'tiles');
await Promise.all(Array.from({length:8},async()=>{
  while(queue.length){
    const key=queue.pop(),path='.astro/dem/'+key.replaceAll('/','-')+'.png';
    if(!existsSync(path)){
      const {stdout}=await promisify(execFile)('curl.exe',['-fsSL','--retry','3','--max-time','35','https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key+'.png'],{encoding:'buffer'});
      await sharp(stdout).metadata();
      writeFileSync(path,stdout);
    }
    tiles.set(key,await sharp(path).removeAlpha().raw().toBuffer());
  }
}));
// Each byte is one land cell (0 outside). Store elevation in metres in the header.
for(const {code,width:w,height:h,points,factor} of jobs){
  const heights=points.map(p=>{
    if(!p)return -1;
    const [key,i]=p,tile=tiles.get(key);
    return Math.max(0,tile[i]*256+tile[i+1]+tile[i+2]/256-32768);
  });
  const peak=Math.ceil(heights.reduce((a,b)=>Math.max(a,b),0));
  if(!peak || peak>9000)throw Error('Invalid elevation '+code);
  const grid=Buffer.alloc(4+w*h/(factor*factor));
  grid[0]=w/factor;grid[1]=h/factor;grid.writeUInt16LE(peak,2);
  for(let y=0;y<h;y+=factor)for(let x=0;x<w;x+=factor){
    let sum=0,n=0;
    for(let a=0;a<factor;a++)for(let b=0;b<factor;b++){
      const v=heights[(y+a)*w+x+b];
      if(v>=0){sum+=v;n++}
    }
    if(n>=factor*factor*.45)grid[4+y/factor*grid[0]+x/factor]=1+Math.round(254*sum/n/peak);
  }
  writeFileSync(out+'/'+code+'.bin',grid);
  // Orthographic relief, illuminated from the north-west. Paint distant rows first.
  const pad=12*factor;
  const pixels=Buffer.alloc(w*(h+pad)*4);
  for(let i=0;i<heights.length;i++){
    const v=heights[i];
    if(v<0)continue;
    const x=i%w,y=Math.floor(i/w);
    const level=(a,b)=>a<0||a>=w||b<0||b>=h||heights[b*w+a]<0?v:heights[b*w+a];
    const dx=(level(x+1,y)-level(x-1,y))/Math.max(180,peak*.095);
    const dy=(level(x,y+1)-level(x,y-1))/Math.max(180,peak*.095);
    const light=(.55+.52*dx+.65*dy)/Math.hypot(dx,dy,1);
    const tone=67+light*89+Math.sqrt(v/peak)*53;
    const k=Math.round(pad*v/Math.max(peak,1500));
    for(let j=0;j<=k;j++){
      const offset=((y+pad-k+j)*w+x)*4;
      const c=j?Math.max(50,tone*.62):tone;
      pixels.set([c*.89,c+5,c*1.03+14,255],offset);
    }
  }
  await sharp(pixels,{raw:{width:w,height:h+pad,channels:4}}).webp({quality:94}).toFile(out+'/'+code+'.webp');
  console.log(code,w,h,peak);
}

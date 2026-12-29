import {sculptShanghai} from "./shanghai";
import {templeShade} from "./beijing";
import {sculptTianjin} from "./tianjin";
import {sculptJiangsu} from "./jiangsu";
import {sculptZhejiang} from "./zhejiang";
import {sculptHubei} from "./hubei";
import {sculptShandong} from "./shandong";
import {sculptGuangdong} from "./guangdong";
import {sculptHenan} from "./henan";
import {sculptHebei} from "./hebei";
import {sculptLiaoning} from "./liaoning";
import {sculptShanxi} from "./shanxi";
import {sculptShaanxi} from "./shaanxi";
import {sculptGansu} from "./gansu";
import {sculptQinghai} from "./qinghai";
import {sculptTibet} from "./tibet";
import {sculptHongKong} from "./hongKong";

// In the small standalone model, isolated cells extrude into tall needles.
// Filter before downsampling so both mesh resolutions keep the same islands.
// The map itself uses the full vector coastline.
function removeTinyFragments(grid:Uint8Array){
  const width=grid[0], land=grid.subarray(4);
  const seen=new Uint8Array(land.length);
  const queue:number[]=[];
  function visit(i:number){
    if(land[i] && !seen[i]){
      seen[i]=1;
      queue.push(i);
    }
  }
  for(let i=0;i<land.length;i++){
    if(!land[i] || seen[i])continue;
    queue.length=0;
    visit(i);
    for(const cell of queue){
      visit(cell-width);
      visit(cell+width);
      if(cell%width>0)visit(cell-1);
      if(cell%width<width-1)visit(cell+1);
    }
    if(queue.length<16)for(const cell of queue)land[cell]=0;
  }
}

// Adjacent land cells share a corner height. Only exposed edges need a cut face.
function geometry(grid:Uint8Array, code:string) {
  const sculpt=code==="310000" ? sculptShanghai : code==="120000" ? sculptTianjin :
    code==="320000" ? sculptJiangsu : code==="330000" ? sculptZhejiang :
    code==="420000" ? sculptHubei : code==="370000" ? sculptShandong :
    code==="440000" ? sculptGuangdong : code==="410000" ? sculptHenan :
    code==="130000" ? sculptHebei : code==="210000" ? sculptLiaoning :
    code==="140000" ? sculptShanxi : code==="610000" ? sculptShaanxi :
    code==="620000" ? sculptGansu : code==="630000" ? sculptQinghai :
    code==="540000" ? sculptTibet : code==="810000" ? sculptHongKong : undefined;
  const beijing=code==="110000";
  const w=grid[0], h=grid[1], peak=grid[2]+256*grid[3], n=Math.max(w,h);
  const cell=(x:number,y:number)=>x<0||x>=w||y<0||y>=h?0:grid[4+y*w+x];
  const pos:number[]=[], colors:number[]=[], indices:number[]=[];
  const stride=w+1, count=stride*(h+1);
  // Grids encode fractions of a local peak. Restore metres before applying
  // the same vertical scale to every province (including preview meshes).
  const depth=.062, relief=peak/28000;
  for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
    const values=[cell(x,y),cell(x-1,y),cell(x,y-1),cell(x-1,y-1)].filter(Boolean);
    const v=values.reduce((sum,a)=>sum+a-1,0)/(254*(values.length||1));
    const px=(x-w/2)/n, pz=(y-h/2)/n;
    const shade=beijing ? templeShade(px,pz) : 1;
    colors.push((.29+.64*v)*shade,(.41+.48*v)*shade,(.49+.31*v)*shade);
    const height=sculpt ? sculpt(px,pz,v*relief,colors) : v*relief;
    pos.push(px,height,pz);
  }
  function wall(a:number,b:number){
    const i=pos.length/3;
    for(const id of [a,b,a+count,b+count]){
      const base=(id%count)*3;
      pos.push(pos[base],id<count?pos[base+1]:-depth,pos[base+2]);
      if(id<count)colors.push(.32,.36,.39);
      else colors.push(.065,.085,.115);
    }
    indices.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!cell(x,y))continue;
    const a=y*stride+x,b=a+1,c=a+stride,d=c+1;
    indices.push(a,c,b,b,c,d);
    if(!cell(x,y-1))wall(a,b);
    if(!cell(x+1,y))wall(b,d);
    if(!cell(x,y+1))wall(d,c);
    if(!cell(x-1,y))wall(c,a);
  }
  const position=new Float32Array(pos),normal=new Float32Array(pos.length);
  const color=Uint8Array.from(colors,v=>Math.round(v*255));
  const index=new Uint16Array(indices);
  if(position.length/3>65535) throw Error("Terrain exceeds index range");
  for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    const ux=position[b]-position[a],uy=position[b+1]-position[a+1],uz=position[b+2]-position[a+2];
    const vx=position[c]-position[a],vy=position[c+1]-position[a+1],vz=position[c+2]-position[a+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    for(let j=i;j<i+3;j++){
      const k=index[j]*3;
      normal[k]+=nx;normal[k+1]+=ny;normal[k+2]+=nz;
    }
  }
  for(let i=0;i<normal.length;i+=3){
    const length=Math.hypot(normal[i],normal[i+1],normal[i+2])||1;
    normal[i]/=length;normal[i+1]/=length;normal[i+2]/=length;
  }
  return {position,normal,color,index};
}
// Preserve narrow pieces of coastline while averaging 2x2 height samples.
function previewGrid(grid:Uint8Array){
  const w=grid[0],h=grid[1],width=Math.ceil(w/2),height=Math.ceil(h/2);
  const small=new Uint8Array(4+width*height);
  small.set([width,height,grid[2],grid[3]]);
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
    let sum=0,count=0;
    for(let j=y;j<Math.min(y+2,h);j++)for(let i=x;i<Math.min(x+2,w);i++){
      const cell=grid[4+j*w+i];
      if(cell){sum+=cell;count++}
    }
    if(count)small[4+(y/2)*width+x/2]=Math.round(sum/count);
  }
  return small;
}
export type MeshBuffers=ReturnType<typeof geometry>;
export type TerrainBuffers={full:MeshBuffers;preview:MeshBuffers};
self.onmessage=({data:{grid,code}})=>{
  try {
    removeTinyFragments(grid);
    const buffers={full:geometry(grid,code),preview:geometry(previewGrid(grid),code)};
    const transfer=Object.values(buffers).flatMap(m=>Object.values(m).map(a=>a.buffer));
    self.postMessage({code,buffers},{transfer});
  } catch(error){self.postMessage({code,error:String(error)})}
};

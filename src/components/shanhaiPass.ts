import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, Mesh, Shape, ShapeGeometry
} from "three";
import {beacons,dragonHead,halfWall,pass,walls} from "./hebei";
import {assemble} from "./landmark";
import type {MeshBuffers} from "./province.worker";

// The worker emits the regular top grid first. Match its two triangles per cell.
export function terrainSampler({position:p}:MeshBuffers){
  let stride=1;
  while(p[stride*3+2]===p[2])stride++;
  const n=Math.round(1/(p[3]-p[0]));
  return (x:number,z:number)=>{
    const u=(x-p[0])*n,v=(z-p[2])*n,i=Math.floor(u),j=Math.floor(v);
    if(i<0||i>=stride-1||j<0||j>=n)return 0;
    const k=3*(i+j*stride)+1,s=u-i,t=v-j;
    const a=p[k],b=p[k+3],c=p[k+3*stride],d=p[k+3*stride+3];
    return s+t<=1 ? a+(b-a)*s+(c-a)*t : d+(c-d)*(1-s)+(b-d)*(1-t);
  };
}

type Height=ReturnType<typeof terrainSampler>;
function curtain(path:number[][],height:Height,stone:BufferGeometry[],caps:BufferGeometry[]){
  const stations=path.map(([x,z],i)=>{
    const [a,b]=path[Math.max(0,i-1)],[c,d]=path[Math.min(i+1,path.length-1)];
    const yaw=Math.atan2(b-d,c-a),dx=Math.sin(yaw)*halfWall,dz=Math.cos(yaw)*halfWall;
    const left=height(x-dx,z-dz),right=height(x+dx,z+dz);
    const crest=Math.max(left,right,height(x,z),height(x+dx/2,z+dz/2),height(x-dx/2,z-dz/2));
    return {x,z,dx,dz,yaw,left,right,crest};
  });
  const points:number[]=[],indices:number[]=[];
  let distance=0;
  stations.forEach(({x,z,dx,dz,yaw,left,right,crest},i)=>{
    // Smooth the parapet only. Both footings follow the unmodified relief.
    const nearby=stations.slice(Math.max(0,i-4),i+5);
    const top=.032+Math.max(crest-.005,nearby.reduce((s,p)=>s+p.crest,0)/nearby.length);
    const k=points.length/3;
    const sea=x>.278;
    points.push(x-dx,sea ? -.016 : left-.004,z-dz,x-dx,top,z-dz,x+dx,top,z+dz,x+dx,sea ? -.016 : right-.004,z+dz);
    if(i){
      for(let j=k;j<k+3;j++)indices.push(j-4,j-3,j,j,j-3,j+1);
      distance+=Math.hypot(x-stations[i-1].x,z-stations[i-1].z);
    }
    if(distance<.032 || beacons.some(([a,b])=>Math.hypot(a-x,b-z)<.032))return;
    distance=0;
    stone.push(new BoxGeometry(.017,.012,.014).rotateY(yaw).translate(x+dx*.38,top+.002,z+dz*.38));
    caps.push(new BoxGeometry(.017,.003,.014).rotateY(yaw).translate(x+dx*.38,top+.009,z+dz*.38));
  });
  const strip=new BufferGeometry();
  strip.setAttribute("position",new Float32BufferAttribute(points,3));
  strip.setIndex(indices);
  const masonry=strip.toNonIndexed();
  strip.dispose();
  masonry.computeVertexNormals();
  return masonry;
}

function eaves(y:number,w:number,d:number){
  const points:number[]=[],indices:number[]=[];
  const corners=[[-1,1],[1,1],[1,-1],[-1,-1]];
  for(let j=0;j<=5;j++){
    const t=j/5;
    for(let i=0;i<32;i++){
      const side=Math.floor(i/8),u=i%8/8;
      const [a,b]=corners[side],[c,e]=corners[(side+1)%4];
      const x=a+(c-a)*u,z=b+(e-b)*u;
      const lift=.016*(x*z)**4*(1-t)**2;
      points.push(w*x*(1-.58*t),.036*t*t+lift,d*z*(1-t));
      if(j){
        const l=(j-1)*32+i,r=(j-1)*32+(i+1)%32;
        indices.push(l,r,l+32,r,r+32,l+32);
      }
    }
  }
  const roof=new BufferGeometry();
  roof.setAttribute("position",new Float32BufferAttribute(points,3));
  roof.setIndex(indices);
  roof.computeVertexNormals();
  return roof.translate(pass.x,y,pass.z);
}

export class ShanhaiPass extends Group {
  private sea=new Group();
  private water;
  constructor(terrain:MeshBuffers){
    super();
    const height=terrainSampler(terrain);
    const stone:BufferGeometry[]=[],caps:BufferGeometry[]=[],tiles:BufferGeometry[]=[],posts:BufferGeometry[]=[];
    const roofs:BufferGeometry[]=[];
    const strips=walls.map(path=>curtain(path,height,stone,caps));
    const {x,z}=pass;
    const base=new Shape();
    base.moveTo(-.055,.001);base.lineTo(-.018,.001);base.lineTo(-.018,.036);
    base.absarc(0,.036,.018,Math.PI,0,true);
    base.lineTo(.018,.001);base.lineTo(.055,.001);base.lineTo(.05,.099);
    base.lineTo(-.05,.099);base.closePath();
    const platform=new ExtrudeGeometry(base,{depth:.062,bevelEnabled:false}).translate(x,0,z-.031);
    platform.deleteAttribute("uv");
    strips.push(platform);
    assemble(this,strips,0x756d61);
    // A thin stone arch frames the open tunnel.
    const arch=new Shape();
    arch.moveTo(-.023,.005);arch.lineTo(-.023,.036);arch.absarc(0,.036,.023,Math.PI,0,true);
    arch.lineTo(.023,.005);arch.lineTo(.018,.005);arch.lineTo(.018,.036);
    arch.absarc(0,.036,.018,0,Math.PI);arch.lineTo(-.018,.005);arch.closePath();
    assemble(this,[new ShapeGeometry(arch).translate(x,0,z+.0315)],0xd3bfa1);
    caps.push(new BoxGeometry(.113,.009,.072).translate(x,.102,z));
    for(const [y,w,d] of [[.106,.079,.047],[.169,.063,.038]]){
      stone.push(new BoxGeometry(w,.042,d).translate(x,y+.02,z));
      for(const side of [-1,1])for(let j=-2;j<=2;j++){
        posts.push(new CylinderGeometry(.0034,.004,.043,8).translate(x+j*w/4,y+.02,z+side*d/2));
      }
      tiles.push(new BoxGeometry(w+.037,.007,d+.026).translate(x,y+.04,z));
      roofs.push(eaves(y+.042,w*.87,d*.94));
    }
    tiles.push(new BoxGeometry(.048,.006,.01).translate(x,.248,z));
    for(const [u,v] of beacons){
      let peak=height(u,v),low=peak;
      for(let a=-.02;a<=.021;a+=.005)for(let b=-.02;b<=.021;b+=.005){
        const h=height(u+a,v+b);
        peak=Math.max(peak,h);low=Math.min(low,h);
      }
      const top=peak+.054,foot=low-.004;
      stone.push(new BoxGeometry(.04,top-foot,.04).translate(u,(top+foot)/2,v));
      caps.push(new BoxGeometry(.045,.005,.045).translate(u,top-.004,v));
      for(const side of [-1,1])for(const end of [-1,1]){
        caps.push(new BoxGeometry(.014,.01,.014).translate(u+side*.013,top+.004,v+end*.013));
      }
    }
    stone.push(new BoxGeometry(.045,.047,.042).rotateY(-.65).translate(dragonHead.x,.005,dragonHead.z));
    assemble(this,stone,0x81786b);
    assemble(this,caps,0xb6a78e);
    assemble(this,tiles,0x405a70);
    assemble(this,roofs,0x536f82);
    assemble(this,posts,0x87483f);

    const shore=new Shape();
    shore.moveTo(.27,.11);
    shore.bezierCurveTo(.313,.114,.378,.139,.392,.076);
    shore.bezierCurveTo(.411,-.003,.324,-.036,.263,.019);
    shore.quadraticCurveTo(.244,.057,.27,.11);
    const sea=new ShapeGeometry(shore,20).rotateX(-Math.PI/2).translate(0,-.007,0);
    this.water=assemble(this.sea,[sea],0x507e92);
    const shelf=new ExtrudeGeometry(shore,{depth:.041,bevelEnabled:false,curveSegments:20})
      .rotateX(-Math.PI/2).translate(0,-.05,0);
    assemble(this,[shelf],0x314d60);
    this.add(this.sea);
    const rocks=[[.298,-.024,.011],[.313,-.018,.008],[.361,-.077,.013],[.371,-.063,.007]];
    assemble(this,rocks.map(([u,v,r],i)=>new DodecahedronGeometry(r).rotateY(i)
      .scale(1,.85,.74).translate(u,-.006,v)),0x536472);
  }

  updateSea(now:number){
    const a=2*Math.PI*now/17000;
    this.sea.position.y=.0009*Math.sin(a);
    this.water.roughness=.52+.046*Math.sin(1.4*a);
  }

  dispose(){
    this.traverse(obj=>{
      if(obj instanceof Mesh){
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
    this.clear();
  }
}

import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry, DoubleSide,
  Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Shape, ShapeGeometry, SphereGeometry
} from "three";
import {assemble} from "./landmark";
import {halls,hunyuan,posts,reach,streamWidth,streamZ} from "./shanxi";

// Project the decks and roof edges back along the local key-light direction.
// Soft edges are baked into the rock rather than rendered in a shadow pass.
function occlusion(x:number,y:number,z:number){
  let shade=0;
  for(const hall of halls){
    const drop=hall.y-y;
    const shift=Math.min(.085,Math.max(0,drop))*.62;
    const dx=Math.max(0,Math.abs(x-hall.x-shift)-hall.w*.53);
    const dy=Math.max(0,drop-(.064-z),-drop-.06);
    shade=Math.max(shade,.58*Math.exp(-(dx*dx+dy*dy)/.00019));
  }
  return 1-shade;
}

function escarpment(){
  const xyz:number[]=[],colors:number[]=[],indices:number[]=[];
  const nx=36,ny=48,stride=nx+1;
  for(let j=0;j<=ny;j++){
    const t=j/ny;
    for(let i=0;i<=nx;i++){
      const u=2*i/nx-1;
      const x=u*(.108-.014*t+.004*Math.sin(14*t))+.005*Math.sin(9*t);
      const y=-.026+t*(.365-.029*u*u+.008*Math.sin(9*u)+.004*Math.cos(18*u));
      const vein= Math.sin(19*u+1.6*t)+.61*Math.cos(42*u-2*t)+.3*Math.sin(64*u);
      const z=-.019+.007*vein+.004*Math.sin(21*t+u)+.039*t**12+.021*(1-t)**6;
      const light=(.88+.12*vein)*occlusion(x,y,z);
      xyz.push(x,y,z);
      colors.push(light,light,light);
    }
  }
  const count=xyz.length/3;
  for(let i=0;i<count;i++){
    const t=Math.floor(i/stride)/ny;
    xyz.push(xyz[3*i]*.76+.009,xyz[3*i+1]-.007,-.078+.025*t+.004*Math.cos(i%stride));
    colors.push(.76,.8,.84);
  }
  function quad(a:number,b:number,c:number,d:number){
    indices.push(a,b,c,b,d,c);
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const a=j*stride+i,b=a+1,c=a+stride,d=c+1;
    quad(a,b,c,d);
    quad(b+count,a+count,d+count,c+count);
    if(!i)quad(a,c,a+count,c+count);
    if(i===nx-1)quad(d,b,d+count,b+count);
    if(j===ny-1)quad(c,d,c+count,d+count);
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(xyz,3));
  geo.setAttribute("color",new Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new Mesh(geo,new MeshStandardMaterial({color:0x657c8c,vertexColors:true,roughness:.88}));
}

function roof(x:number,y:number,w:number){
  const xyz:number[]=[],indices:number[]=[];
  for(let j=-4;j<=4;j++)for(let i=-6;i<=6;i++){
    const u=i/6,v=j/4;
    const h=.029*(1-Math.abs(v))**2+.013*(u*v)**4;
    xyz.push(x+w*u*(.83+.17*Math.abs(v)),y+h,.022+v*.043);
    if(i>-6&&j>-4){
      const k=xyz.length/3-1;
      indices.push(k-14,k-1,k-13,k-1,k,k-13);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(xyz,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function veil(){
  const geo=new SphereGeometry(1,24,12);
  const p=geo.getAttribute("position"),colors:number[]=[];
  for(let i=0;i<p.count;i++)colors.push(1,1,1,Math.abs(p.getY(i))**3);
  geo.setAttribute("color",new Float32BufferAttribute(colors,4));
  geo.scale(.091,.012,.036);
  return new Mesh(geo,new MeshBasicMaterial({color:0xe0eaf0,vertexColors:true,transparent:true,
    opacity:.16,depthWrite:false}));
}

export class HangingTemple extends Group {
  private mist=veil();
  constructor(){
    super();
    this.position.set(hunyuan.x,hunyuan.level,hunyuan.z);
    this.add(escarpment(),this.mist);
    const wood:BufferGeometry[]=[],tiles:BufferGeometry[]=[],eaves:BufferGeometry[]=[];
    const rails:BufferGeometry[]=[],windows:BufferGeometry[]=[],supports:BufferGeometry[]=[];
    for(const {x,y,z} of posts){
      supports.push(new CylinderGeometry(.0043,.005,y+.002,10).translate(x,y/2-.002,z));
    }
    for(const {x,y,w} of halls){
      wood.push(new BoxGeometry(w+.008,.012,.09).translate(x,y,.015));
      const floors=x<0?2:1;
      for(let i=0;i<floors;i++){
        const floor=y+.062*i,width=w-i*.012;
        wood.push(new BoxGeometry(width,.05,.065).translate(x,floor+.028,.006));
        for(const side of [-1,1]){
          windows.push(new BoxGeometry(width*.32,.019,.003).translate(x+side*width*.21,floor+.032,.039));
        }
        tiles.push(roof(x,floor+.056,width*.68));
        eaves.push(new BoxGeometry(width*1.26,.007,.078).translate(x,floor+.054,.022),
          new BoxGeometry(width*1.16,.006,.007).translate(x,floor+.086,.022));
      }
      rails.push(new BoxGeometry(w+.006,.004,.004).translate(x,y+.022,.057));
      for(const t of [-.48,0,.48])wood.push(new BoxGeometry(.004,.02,.004).translate(x+w*t,y+.014,.057));
    }
    // A short rising stair-bridge spans the two cantilevered platforms.
    const [a,b]=halls;
    const start=a.x+a.w/2,end=b.x-b.w/2;
    const angle=Math.atan2(b.y-a.y,end-start),length=Math.hypot(end-start,b.y-a.y);
    for(const dz of [0,.021]){
      const beam=dz?rails:wood;
      beam.push(new BoxGeometry(length+.003,dz ? .004:.009,dz ? .004:.03)
        .rotateZ(angle).translate((start+end)/2,(a.y+b.y)/2+dz,dz ? .055:.042));
    }
    for(let i=1;i<=3;i++){
      wood.push(new BoxGeometry(.004,.023,.004).translate(start+(end-start)*i/4,a.y+(b.y-a.y)*i/4+.01,.055));
    }
    assemble(this,wood,0x85443b);
    assemble(this,supports,0x683c32);
    assemble(this,tiles,0x364f64).side=DoubleSide;
    assemble(this,eaves,0x273e4e);
    assemble(this,rails,0xd4bf98);
    const light=assemble(this,windows,0xb69c78);
    light.emissive.setHex(0xffdc9f);
    light.emissiveIntensity=.12;

    const stream=new Shape();
    stream.moveTo(-reach,-streamZ(-reach));
    for(const sign of [-1,1])for(let i=1;i<=48;i++){
      const x=sign*reach*(1-i/24);
      stream.lineTo(x,-streamZ(x)-sign*streamWidth(x));
    }
    assemble(this,[new ShapeGeometry(stream).rotateX(-Math.PI/2).translate(0,-.001,0)],0x416979);
    const rocks=[[-.084,.047,.022],[-.057,.092,.011],[.073,.063,.013],[.09,.036,.019]];
    assemble(this,rocks.map(([x,z,r],i)=>new DodecahedronGeometry(r).rotateY(i)
      .scale(1,.74,.85).translate(x,.003,z)),0x586d7a);
    const pine:BufferGeometry[]=[],bark:BufferGeometry[]=[];
    for(const [x,z,h] of [[-.088,.031,.068],[.091,.023,.048]]){
      bark.push(new CylinderGeometry(.002,.004,h,8).translate(x,h/2,z));
      pine.push(new DodecahedronGeometry(1).scale(.022,.01,.014).translate(x,h,z),
        new DodecahedronGeometry(1).scale(.015,.008,.011).translate(x+.004,h+.012,z));
    }
    assemble(this,pine,0x354f4b);
    assemble(this,bark,0x514238);
    this.updateMist(0);
  }

  updateMist(now:number){
    const a=2*Math.PI*now/32000;
    this.mist.position.set(.017*Math.sin(a),.022+.003*Math.cos(a),.066);
    this.mist.material.opacity=.16+.035*Math.sin(a);
  }

  dispose(){
    this.traverse(part=>{
      if(part instanceof Mesh){
        part.geometry.dispose();
        part.material.dispose();
      }
    });
    this.clear();
  }
}

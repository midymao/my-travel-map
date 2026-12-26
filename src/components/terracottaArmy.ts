import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry,
  TorusGeometry, Vector3
} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {assemble} from "./landmark";
import {lintong} from "./shaanxi";

const ranks=Array.from({length:24},(_,i)=>{
  const row=Math.floor(i/6),file=i%6;
  const general=row===3 && (file===2 || file===3);
  return {x:[-.1,-.073,-.045,.045,.073,.1][file],z:(row-1.5)*.028,
    general,scale:(general?1.16:1)+.018*Math.sin(13*i),angle:.036*Math.cos(9*i)};
});

function oval(x:number,y:number,z:number,w:number,h:number,d:number){
  return new SphereGeometry(1,8,6).scale(w,h,d).translate(x,y,z);
}

function warrior(){
  const parts:BufferGeometry[]=[
    new BoxGeometry(.015,.002,.01).translate(0,.001,0),
    // Flared skirt, belted cuirass and a broad shoulder line.
    new CylinderGeometry(.0065,.0095,.012,8).scale(1,1,.7).translate(0,.018,0),
    new CylinderGeometry(.009,.0065,.014,8).scale(1,1,.72).translate(0,.03,0),
    oval(0,.036,0,.0104,.0038,.006),
    new CylinderGeometry(.003,.0035,.006,8).translate(0,.04,0),
    oval(0,.046,.0008,.0064,.0068,.0059),
    oval(.0014,.052,-.001,.0036,.003,.0033)
  ];
  for(const side of [-1,1]){
    parts.push(new CylinderGeometry(.003,.0026,.015,6).translate(side*.004,.008,0),
      new CylinderGeometry(.0029,.0021,.018,6).rotateX(-.16).translate(side*.009,.027,.0016));
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  // Keep the skirt and belt darker so the rows read separately.
  const p=geometry.getAttribute("position"),tones:number[]=[];
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),value=y<.026 ? .46 : y<.04 ? .77 : 1;
    tones.push(value,value,value);
  }
  geometry.setAttribute("color",new Float32BufferAttribute(tones,3));
  return geometry;
}

// Bake short shadows opposite the shared upper-left key light into the pit floor.
function earth(){
  const geo=new PlaneGeometry(2*lintong.w,2*lintong.d,48,28).rotateX(-Math.PI/2);
  const pos=geo.getAttribute("position"),colors:number[]=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    const edge=Math.min(lintong.w-Math.abs(x),lintong.d-Math.abs(z));
    let shade=.94-.56*Math.exp(-edge/.009);
    for(const site of ranks){
      const dx=x-site.x,dz=z-site.z;
      if(Math.abs(dx)>.035 || Math.abs(dz)>.025)continue;
      const t=Math.min(.019,Math.max(0,.7*dx-.46*dz));
      shade-=.66*Math.exp(-((dx-t)**2+(dz+.66*t)**2)/.000052)*(1-18*t);
    }
    const lane=Math.abs(x);
    shade-=.35*Math.exp(-((Math.abs(lane-.059)-.027)**2)/.00003);
    if(lane<.034)shade-=.37*Math.exp(-((z/.05)**4));
    colors.push(shade,shade,shade);
  }
  geo.setAttribute("color",new Float32BufferAttribute(colors,3));
  return new Mesh(geo,new MeshStandardMaterial({color:0x52443c,vertexColors:true,roughness:.92}));
}

function chariot(group:Group){
  const clay:BufferGeometry[]=[],cart:BufferGeometry[]=[];
  for(const x of [-.024,-.008,.008,.024]){
    clay.push(oval(x,.016,.022,.0066,.0076,.015),
      new CylinderGeometry(.004,.0055,.018,7).rotateX(.48).translate(x,.025,.034),
      oval(x,.033,.04,.0048,.005,.007));
    for(const s of [-1,1]){
      clay.push(new CylinderGeometry(.0019,.0013,.015,5).translate(x+s*.0035,.008,.013),
        new CylinderGeometry(.0019,.0013,.015,5).translate(x+s*.0035,.008,.03));
    }
  }
  cart.push(new BoxGeometry(.038,.006,.026).translate(0,.014,-.026),
    new BoxGeometry(.038,.014,.004).translate(0,.021,-.015),
    new BoxGeometry(.059,.003,.003).translate(0,.018,.004),
    new BoxGeometry(.003,.004,.056).translate(0,.015,-.001));
  for(const s of [-1,1]){
    cart.push(new TorusGeometry(.012,.0022,6,16).rotateY(Math.PI/2).translate(.022*s,.014,-.026),
      new BoxGeometry(.003,.011,.022).translate(.017*s,.021,-.026));
  }
  assemble(group,clay,0xaea497);
  assemble(group,cart,0x84766a);
}

export class TerracottaArmy extends Group {
  private soldiers=new InstancedMesh(warrior(),new MeshStandardMaterial({
    color:0xb9afa2,roughness:.84,metalness:.06,vertexColors:true
  }),ranks.length);
  private tone=new Color();

  constructor(){
    super();
    this.position.set(lintong.x,lintong.floor,lintong.z);
    this.rotation.y=lintong.yaw;
    this.add(earth(),this.soldiers);
    const matrix=new Matrix4(),size=new Vector3();
    ranks.forEach(({x,z,angle,scale,general},i)=>{
      matrix.makeRotationY(angle).scale(size.set(general?1.1:1,scale,1)).setPosition(x,0,z);
      this.soldiers.setMatrixAt(i,matrix);
    });
    const {w,d,depth}=lintong;
    const walls:BufferGeometry[]=[],rim:BufferGeometry[]=[];
    for(const s of [-1,1]){
      rim.push(new BoxGeometry(.009,.048,2*d).translate(s*(w-.0045),depth-.024,0),
        new BoxGeometry(2*w-.018,.048,.009).translate(0,depth-.024,s*(d-.0045)));
      for(const x of [.031,.086]){
        walls.push(new BoxGeometry(.005,.011,2*d-.018).translate(s*x,.005,0));
      }
    }
    assemble(this,walls,0x655241);
    assemble(this,rim,0x718390);
    chariot(this);
    this.updateLight(0);
  }

  updateLight(now:number){
    const sweep=.4*((now%10000)/10000)-.2;
    ranks.forEach(({x,z,general},i)=>{
      const warmth=.095*Math.exp(-(((x+.32*z-sweep)/.041)**2));
      this.tone.setRGB(1+warmth+(general ? .31:0),1+.57*warmth+(general ? .16:0),1+.15*warmth);
      this.soldiers.setColorAt(i,this.tone);
    });
    this.soldiers.instanceColor!.needsUpdate=true;
  }

  dispose(){
    this.traverse(part=>{
      if(part instanceof Mesh){
        if(part instanceof InstancedMesh)part.dispose();
        part.geometry.dispose();
        part.material.dispose();
      }
    });
    this.clear();
  }
}

import {
  BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, LatheGeometry, Mesh, MeshStandardMaterial, Path, Shape, SphereGeometry, Vector2
} from "three";
import {assemble} from "./landmark";
import {dyke,hangzhou,hill,lake,lakeRadius,lanterns} from "./zhejiang";

const turn=2*Math.PI;

// Wrap five pierced panels around each stone lantern. The warm core is recessed.
function piercedBand(){
  const r=.018, half=r*turn/10;
  const panel=new Shape();
  panel.moveTo(-half,-.009); panel.lineTo(-half,.009);
  panel.lineTo(half,.009); panel.lineTo(half,-.009); panel.closePath();
  const hole=new Path();
  hole.absarc(0,0,.0067,0,turn,false);
  panel.holes.push(hole);
  const band=new ExtrudeGeometry(panel,{depth:.002,bevelEnabled:false,curveSegments:9});
  const p=band.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const a=p.getX(i)/r, radius=r+p.getZ(i);
    p.setXYZ(i,radius*Math.sin(a),p.getY(i),radius*Math.cos(a));
  }
  band.computeVertexNormals();
  return band;
}

// Four subdivisions on each face let the eight tips curl above the eave.
function eave(radius:number,y:number,top:boolean){
  const roof=new CylinderGeometry(.008,radius,1,32,3);
  const p=roof.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),t=p.getY(i)+.5;
    const a=Math.atan2(x,z),edge=Math.cos(4*a)**2;
    const r=radius*(1-t)+.008*t;
    const scale=(1-.075*(1-edge))*(1-.22*Math.sin(Math.PI*t));
    const lift=.007*edge*(1-t)**3;
    const h=(top ? .032 : .019)*t*t+lift;
    p.setXYZ(i,x*scale,y+(Math.hypot(x,z)<r*.1 && t===0 ? -.006 : h),z*scale);
  }
  roof.computeVertexNormals();
  return roof.translate(hill.x,0,hill.z);
}

// A flat lake with soft contact shadows baked into the surface vertices.
function waterSurface(){
  const points:number[]=[],colors:number[]=[],indices:number[]=[];
  const segments=80;
  for(let j=0;j<=24;j++)for(let i=0;i<segments;i++){
    const a=i*turn/segments,r=lakeRadius(a)*j/24;
    const x=lake.rx*r*Math.cos(a),z=lake.z+lake.rz*r*Math.sin(a);
    const d=Math.hypot(x-hill.x,z-hill.z);
    const shade=1-.37*Math.exp(-(((x-dyke)/.014)**2))-.34*Math.exp(-((d/.049)**2));
    let light=shade;
    for(const [u,v] of lanterns)light-=.65*Math.exp(-((x-u)**2+(z-v)**2)/.00044);
    colors.push(light,light,light);
    points.push(x,lake.level,z);
    if(j){
      const b=(j-1)*segments+i,c=(j-1)*segments+(i+1)%segments;
      indices.push(b,c,b+segments,c,c+segments,b+segments);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(points,3));
  geo.setAttribute("color",new Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class WestLake extends Group {
  private water=new MeshStandardMaterial({color:0x395c6e,vertexColors:true,roughness:.48,metalness:.12});
  private boat=new Group();

  constructor(){
    super();
    this.position.set(hangzhou.x,0,hangzhou.z);
    this.rotation.y=Math.PI;
    this.add(new Mesh(waterSurface(),this.water));
    const stone:BufferGeometry[]=[],slate:BufferGeometry[]=[],walls:BufferGeometry[]=[];
    const bands:BufferGeometry[]=[],gold:BufferGeometry[]=[];
    const panel=piercedBand();
    for(const [x,z] of lanterns){
      const profile=[[.019,0],[.019,.007],[.013,.01],[.019,.018],[.02,.021],
        [.02,.039],[.018,.044],[.009,.049],[.008,.054],[.015,.057],
        [.009,.061],[.006,.067],[.009,.072],[.006,.077],[0,.083]];
      // Leave the central strip open for the perforated stonework.
      for(const rows of [profile.slice(0,5),profile.slice(5)]){
        stone.push(new LatheGeometry(rows.map(([a,b])=>new Vector2(a,b)),30).translate(x,0,z));
      }
      for(let i=0;i<5;i++)bands.push(panel.clone().rotateY(i*turn/5).translate(x,.03,z));
      gold.push(new CylinderGeometry(.016,.016,.018,24).translate(x,.03,z));
    }
    panel.dispose();
    assemble(this,bands,0x778c98);
    assemble(this,stone,0xbac4c3);

    const {x,z}=hill;
    walls.push(new CylinderGeometry(.029,.034,.017,8).translate(x,.029,z));
    for(let i=0;i<5;i++){
      const y=.037+i*.029,r=.039-i*.0034;
      walls.push(new CylinderGeometry(r*.6,r*.64,.026,8).translate(x,y+.009,z));
      slate.push(new CylinderGeometry(r*.97,r*.66,.007,8).translate(x,y+.017,z));
      slate.push(eave(r,y+.02,i===4));
    }
    gold.push(new SphereGeometry(.007,16,10).translate(x,.207,z),
      new CylinderGeometry(.001,.004,.023,12).translate(x,.219,z));
    assemble(this,walls,0xb4a997);
    const glow=assemble(this,gold,0xf2dfbc);
    glow.emissive.setHex(0xf2dfbc);
    glow.emissiveIntensity=.28;

    // Two arched openings along the straight Su Causeway.
    const span=new Shape();
    span.moveTo(-.035,0); span.lineTo(-.019,0);
    span.quadraticCurveTo(0,.03,.019,0); span.lineTo(.035,0);
    span.lineTo(.035,.011); span.quadraticCurveTo(0,.035,-.035,.011); span.closePath();
    const arches=[-.021,.049].map(v=>new ExtrudeGeometry(span,{depth:.012,bevelEnabled:false})
      .rotateY(Math.PI/2).translate(dyke-.006,0,v));
    assemble(this,arches,0x8fa2ab);
    assemble(this,slate,0x405b70);

    const hull=new CylinderGeometry(.016,.011,.01,12).scale(1.96,1,.7);
    assemble(this.boat,[hull],0x725846);
    const canopy=new CylinderGeometry(.011,.011,.03,16,1,false,0,Math.PI)
      .rotateZ(Math.PI/2).translate(0,.005,0);
    assemble(this.boat,[canopy],0x9f9179);
    this.add(this.boat);
    this.updateLake(0);
  }

  updateLake(now:number){
    const a=turn*now/24000;
    this.water.roughness=.48+.045*Math.sin(1.5*a);
    this.boat.position.set(.019+.008*Math.sin(a),lake.level+.003,-.028+.003*Math.cos(a));
    this.boat.rotation.y=.23+.064*Math.sin(a);
  }
}

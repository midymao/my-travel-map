import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, Group, InstancedMesh, Mesh,
  type MeshStandardMaterial, Object3D, Shape, ShapeGeometry, SphereGeometry
} from "three";
import { assemble } from "./landmark";
import { crest, duneHeight, oasis, shore } from "./gansu";

function oval(x:number,y:number,z:number,w:number,h:number,d:number){
  return new SphereGeometry(1,10,7).scale(w,h,d).translate(x,y,z);
}

// A low ridge with swept-up corners and a thick, shaded underside.
function eaves(x:number,y:number,z:number,w:number,d:number){
  const roof=new BoxGeometry(2,1,2,10,1,8);
  const p=roof.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getZ(i);
    const slope=1-Math.max(Math.abs(v),Math.abs(u)**2);
    p.setXYZ(i,x+w*u,y+p.getY(i)*.004+w*(.46*slope**2+.19*(u*v)**2),z+d*v);
  }
  roof.computeVertexNormals();
  return roof;
}

function caravan(){
  const parts:BufferGeometry[]=[
    oval(0,.018,0,.014,.007,.006),
    oval(-.006,.023,0,.005,.007,.005),oval(.005,.023,0,.005,.007,.005),
    new CylinderGeometry(.0026,.004,.019,7).rotateZ(-.48).translate(.014,.024,0),
    oval(.020,.033,0,.0055,.0033,.003),
    new CylinderGeometry(.0006,.0016,.005,5).translate(.017,.036,0)
  ];
  for(const x of [-.009,.009])for(const z of [-.003,.003]){
    parts.push(new CylinderGeometry(.0022,.0015,.023,6)
      .rotateZ(z*60).translate(x,.006,z));
  }
  const template=new Group();
  assemble(template,parts,0x825135);
  const body=template.children[0] as Mesh;
  return new InstancedMesh(body.geometry,body.material,4);
}

export class CrescentLake extends Group {
  private herd=caravan();
  private pose=new Object3D();
  private water:MeshStandardMaterial;

  constructor(){
    super();
    this.position.set(oasis.x,oasis.base,oasis.z);
    const lake=new Shape();
    lake.moveTo(-oasis.radius,-shore(-1,true));
    for(const outer of [true,false]){
      for(let i=1;i<=48;i++){
        const t=(i/24-1)*(outer?1:-1);
        lake.lineTo(oasis.radius*t,-shore(t,outer));
      }
    }
    this.water=assemble(this,[new ShapeGeometry(lake).rotateX(-Math.PI/2).translate(0,.002,0)],0x285568);
    const tiles:BufferGeometry[]=[],wood:BufferGeometry[]=[],windows:BufferGeometry[]=[];
    const foliage:BufferGeometry[]=[],reeds:BufferGeometry[]=[];
    for(const [x,z,levels] of [[-.014,-.016,3],[-.055,-.020,1],[.032,-.018,1]]){
      for(let i=0;i<levels;i++){
        const y=i*.023, w=levels===1?.018:.028-i*.004;
        windows.push(new BoxGeometry(w*1.18,.021,w*.82).translate(x,y+.009,z));
        for(const side of [-1,1]){
          wood.push(new BoxGeometry(.004,.023,.004).translate(x+side*w*.62,y+.009,z+w*.48));
        }
        wood.push(new BoxGeometry(w*1.42,.006,w).translate(x,y+.001,z));
        tiles.push(eaves(x,y+.019,z,w,w*.74));
      }
    }
    tiles.push(new CylinderGeometry(.0007,.0026,.013,8).translate(-.014,.078,-.016));
    for(const [x,z,h] of [[-.076,-.022,.026],[.057,-.017,.032],[.070,-.020,.023]]){
      wood.push(new CylinderGeometry(.0015,.002,h,6).translate(x,h*.38,z));
      foliage.push(oval(x,h*.8,z,.008,h*.54,.007));
    }
    for(const t of [-.75,-.51,.44,.69]){
      for(let j=-2;j<=2;j++){
        const u=t+j*.024;
        reeds.push(new CylinderGeometry(.0004,.0016,.012+.004*Math.cos(j),5)
          .rotateZ(-j*.22).translate(u*oasis.radius,.004,shore(u,true)+.003));
      }
    }
    assemble(this,wood,0x703d33);
    assemble(this,tiles,0x354e62);
    assemble(this,foliage,0x566746);
    assemble(this,reeds,0x929054);
    const light=assemble(this,windows,0xc08c58);
    light.emissive.setHex(0xffbf78);
    light.emissiveIntensity=.14;
    this.add(this.herd);
    this.pose.scale.set(1.15,1.52,1.22);
    this.updateOasis(0);
  }

  updateOasis(now:number){
    this.water.roughness=.44+.065*Math.sin(now*.00078);
    const offset=.007*Math.sin(now*.00023);
    for(let i=0;i<this.herd.count;i++){
      const x=-.080+i*.054+offset;
      this.pose.position.set(x,duneHeight(x)-.002,crest(x));
      this.pose.rotation.y=Math.atan2(crest(x-.006)-crest(x+.006),.012);
      this.pose.updateMatrix();
      this.herd.setMatrixAt(i,this.pose.matrix);
    }
    this.herd.instanceMatrix.needsUpdate=true;
  }

  dispose(){
    this.traverse(part=>{
      if(part instanceof Mesh){
        part.geometry.dispose();
        part.material.dispose();
        if(part instanceof InstancedMesh)part.dispose();
      }
    });
    this.clear();
  }
}

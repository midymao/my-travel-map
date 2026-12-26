import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Matrix4, Mesh,
  Quaternion, Shape, ShapeGeometry, TorusGeometry, Vector3
} from "three";
import {assemble} from "./landmark";
import {blocks,guangzhou,reach,riverZ,waterLevel,width} from "./guangdong";

const turn=2*Math.PI;
const up=new Vector3(0,1,0);

// A ruled surface. Pairing different angles on the rotated ellipses makes
// the waist emerge from straight columns, without bending the steel.
function section(a:number,t:number){
  const foot=new Vector3(.062*Math.cos(a),.008,.042*Math.sin(a));
  const crown=new Vector3(.058*Math.cos(a+1.39),.366,.042*Math.sin(a+1.39))
    .applyAxisAngle(up,-.97);
  return foot.lerp(crown,t);
}

function beam(t:number){
  const centre=new Vector3(0,.008+.358*t,0);
  const u=section(0,t).sub(centre),v=section(turn/4,t).sub(centre);
  const frame=new Matrix4().makeBasis(u,v,up.clone().negate());
  // Form the ellipse first, then add a constant thickness even at the waist.
  const thickness=.003;
  const ring=new TorusGeometry(1,thickness,8,42);
  const p=ring.getAttribute("position"),normal=ring.getAttribute("normal");
  const point=new Vector3(),n=new Vector3();
  for(let i=0;i<p.count;i++){
    n.fromBufferAttribute(normal,i);
    point.fromBufferAttribute(p,i).addScaledVector(n,-thickness).applyMatrix4(frame);
    const vertical=-n.z;
    n.set(n.x,0,n.y);
    const horizontal=n.length();
    n.copy(point).normalize().multiplyScalar(horizontal);
    n.y=vertical;
    point.addScaledVector(n,thickness).add(centre);
    p.setXYZ(i,point.x,point.y,point.z);
  }
  ring.computeVertexNormals();
  return ring;
}

export class CantonTower extends Group {
  private pulse={value:-.13};
  private ferries=[new Group(),new Group()];

  constructor(){
    super();
    this.position.set(guangzhou.x,0,guangzhou.z);
    const lattice:BufferGeometry[]=[],stone:BufferGeometry[]=[],core:BufferGeometry[]=[];
    for(let i=0;i<14;i++){
      const a=turn*i/14,base=section(a,0),end=section(a,1);
      const mid=base.clone().lerp(end,.5);
      const column=new CylinderGeometry(.0033,.0035,base.distanceTo(end),8);
      column.applyQuaternion(new Quaternion().setFromUnitVectors(up,end.sub(base).normalize()));
      lattice.push(column.translate(mid.x,mid.y,mid.z));
    }
    for(const t of [0,.13,.26,.39,.66,.79,.92,1])lattice.push(beam(t));
    const steel=assemble(this,lattice,0xabc0cc);
    steel.metalness=.15;
    // One uniform drives the entire lattice, with no geometry uploads per frame.
    steel.onBeforeCompile=shader=>{
      shader.uniforms.uBand=this.pulse;
      shader.vertexShader="varying float towerHeight;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\ntowerHeight=position.y;");
      shader.fragmentShader="varying float towerHeight; uniform float uBand;\n"+shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.13,.079,.033)*(1.0-smoothstep(0.0,.063,abs(towerHeight-uBand)));");
    };

    core.push(new CylinderGeometry(.008,.011,.36,18).translate(0,.185,0),
      new CylinderGeometry(.004,.007,.052,12).translate(0,.392,0),
      new CylinderGeometry(.002,.0038,.032,12).translate(0,.434,0));
    assemble(this,core,0x4f6577);
    stone.push(new CylinderGeometry(.059,.065,.009,40).scale(1,1,.7).translate(0,.007,0),
      new CylinderGeometry(.044,.043,.009,40).scale(1,1,.72).rotateY(-.97).translate(0,.365,0));
    for(const [x,z,w,d,h] of blocks){
      stone.push(new BoxGeometry(w,h,d).translate(x,.003+h/2,z));
    }
    assemble(this,stone,0x7b909f);
    const accent=assemble(this,[beam(.525),
      new CylinderGeometry(.0016,.0025,.012,12).translate(0,.456,0)
    ],0xf2dfbc);
    accent.emissive.setHex(0xf2dfbc);
    accent.emissiveIntensity=.16;

    const outline=new Shape();
    outline.moveTo(-reach,-riverZ(-reach));
    for(const side of [-1,1])for(let i=1;i<=56;i++){
      const x=side*reach*(1-i/28);
      outline.lineTo(x,-riverZ(x)-side*width(x));
    }
    const water=new ShapeGeometry(outline).rotateX(-Math.PI/2).translate(0,waterLevel,0);
    assemble(this,[water],0x34576b);
    for(const ferry of this.ferries){
      assemble(ferry,[new CylinderGeometry(.009,.007,.005,12).scale(2,1,.79)],0x536b7a);
      assemble(ferry,[new BoxGeometry(.022,.006,.011).translate(0,.005,0)],0xc7bfae);
      this.add(ferry);
    }
    this.updateTower(0);
  }

  updateTower(now:number){
    this.pulse.value=-.07+.51*((now%8000)/8000);
    this.ferries.forEach((ferry,i)=>{
      const x=(i ? .056 : -.056)+.014*Math.sin(turn*now/(i ? 31000 : 26000)+i);
      ferry.position.set(x,waterLevel+.001,riverZ(x));
      ferry.rotation.y=-Math.atan(.27*Math.cos(30*x-.42));
    });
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

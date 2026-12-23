import {type BufferGeometry,BufferAttribute,CylinderGeometry,Group,Mesh,MeshStandardMaterial,SphereGeometry,Vector3} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

// A display-scale landmark, positioned in the same projected grid as Shanghai.
export function orientalPearl(){
  const tower=new Group();
  tower.position.set(.006,0,.011);
  const silver=new MeshStandardMaterial({color:0xe3dacc,metalness:.25,roughness:.48});
  const glass=new MeshStandardMaterial({color:0x293a4b,roughness:.28});
  const ruby=new MeshStandardMaterial({color:0xcc405c,emissive:0x461222,roughness:.27,metalness:.25});
  const gold=new MeshStandardMaterial({color:0xf3cc8c,emissive:0x654318});
  const up=new Vector3(0,1,0);
  function rod(a:Vector3,b:Vector3,r:number,material=silver,top=r){
    const beam=new Mesh(new CylinderGeometry(top,r,a.distanceTo(b),12),material);
    beam.position.lerpVectors(a,b,.5);
    beam.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
    tower.add(beam);
  }
  function shaft(y:number,h:number,r:number,material=silver,top=r){
    rod(new Vector3(0,y,0),new Vector3(0,y+h,0),r,material,top);
  }
  function pearl(y:number,r:number){
    const ball=new Mesh(new SphereGeometry(r,24,16),ruby);
    ball.position.y=y;tower.add(ball);
    shaft(y-r*.14,r*.28,r*1.015,glass);
    for(const side of [-1,1])shaft(y+side*r*.14,r*.055,r*1.025,gold);
  }
  shaft(-.008,.03,.108,glass,.096);
  shaft(.022,.008,.096,gold);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3;
    const point=(r:number,y:number)=>new Vector3(r*Math.cos(a),y,r*Math.sin(a));
    rod(point(.084,.025),point(.021,.135),.014);
    rod(point(.018,.024),point(.018,.35),.009);
  }
  pearl(.121,.057);
  for(let i=0;i<5;i++)shaft(.192+i*.023,.012,.032,i%2?glass:silver);
  pearl(.348,.047);
  shaft(.38,.085,.017,silver,.01);
  pearl(.457,.023);
  shaft(.477,.095,.009,silver,.002);
  shaft(.565,.012,.003,ruby);
  // Bake the fixed parts once so the rotating landmark needs only four draws.
  const parts=tower.children.slice() as Mesh<BufferGeometry,MeshStandardMaterial>[];
  tower.clear();
  for(const material of [silver,glass,ruby,gold]){
    const shapes=parts.filter(part=>part.material===material).map(part=>{
      part.updateMatrix();
      return part.geometry.applyMatrix4(part.matrix);
    });
    // Match the terrain's shader variant to avoid compiling a new one on hover.
    const geometry=mergeGeometries(shapes);
    const colors=new Uint8Array(geometry.getAttribute("position").count*3).fill(255);
    geometry.setAttribute("color",new BufferAttribute(colors,3,true));
    material.vertexColors=true;
    tower.add(new Mesh(geometry,material));
    for(const shape of shapes)shape.dispose();
  }
  return tower;
}

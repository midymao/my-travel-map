import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { assemble } from "./landmark";
import { banks, bridge } from "./tianjin";

const radius=.124, axle=.169, count=14, turn=Math.PI*2;

export class TianjinEye extends Group {
  private rotor=new Group();
  private cabins=new InstancedMesh(
    new RoundedBoxGeometry(.02,.018,.026,1,.005),
    new MeshStandardMaterial({color:0xf2dfbc,roughness:.84,metalness:.06}), count
  );
  private placement=new Matrix4();

  constructor(){
    super();
    this.position.set(bridge.x,0,bridge.z);
    this.rotation.y=bridge.yaw;
    const stone:BufferGeometry[]=[], steel:BufferGeometry[]=[];
    for(const [x,z,w,d,h] of banks){
      stone.push(new BoxGeometry(w,h+.003,d).translate(x,h/2-.0015,z));
    }
    stone.push(new BoxGeometry(.222,.012,.086).translate(0,.013,0));
    const up=new Vector3(0,1,0);
    for(const side of [-1,1]){
      stone.push(new BoxGeometry(.043,.016,.079).translate(side*.088,.005,0));
      steel.push(new BoxGeometry(.22,.005,.005).translate(0,.021,side*.04));
      // A-frame on each face, outside the path of the suspended cabins.
      for(const foot of [-1,1]){
        const base=new Vector3(foot*.066,.019,side*.035);
        const top=new Vector3(0,axle,side*.024);
        const strut=new CylinderGeometry(.005,.007,base.distanceTo(top),12);
        const middle=base.clone().lerp(top,.5);
        strut.applyQuaternion(new Quaternion().setFromUnitVectors(up,top.sub(base).normalize()));
        steel.push(strut.translate(middle.x,middle.y,middle.z));
      }
    }
    steel.push(new CylinderGeometry(.014,.014,.066,24).rotateX(Math.PI/2).translate(0,axle,0));
    assemble(this,stone,0x728794);
    assemble(this,steel,0x496579);

    const wheel:BufferGeometry[]=[new TorusGeometry(radius,.006,10,80)];
    for(let i=0;i<count;i++){
      wheel.push(new CylinderGeometry(.0033,.0038,radius,8)
        .translate(0,radius/2,0).rotateZ(i*turn/count));
    }
    assemble(this.rotor,wheel,0x829dad);
    this.rotor.position.y=axle;
    this.add(this.rotor,this.cabins);
    this.updateWheel(0);
  }

  updateWheel(ms:number){
    const angle=turn*(ms%60000)/60000;
    this.rotor.rotation.z=angle;
    // Only translate the cabins in bridge space, independent of the rotating rim.
    for(let i=0;i<count;i++){
      const a=angle+i*turn/count;
      this.cabins.setMatrixAt(i,this.placement.makeTranslation(
        -radius*Math.sin(a),axle+radius*Math.cos(a)-.003,0
      ));
    }
    this.cabins.instanceMatrix.needsUpdate=true;
  }
}

import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh,
  type MeshStandardMaterial, Shape, ShapeGeometry, Vector2
} from "three";
import {assemble} from "./landmark";
import {bank,blocks,clock,ifc,kowloon,peak} from "./hongKong";

function box(w:number,h:number,d:number,x:number,y:number,z:number){
  return new BoxGeometry(w,h,d).translate(x,y,z);
}

function vessel(length:number,width:number){
  const hull=new CylinderGeometry(1,.76,.010,12);
  return hull.scale(length/2,1,width/2).translate(0,.003,0);
}

function starFerry(){
  const boat=new Group();
  const green:BufferGeometry[]=[vessel(.076,.028)];
  const cream:BufferGeometry[]=[];
  for(const y of [.009,.020]){
    cream.push(box(.060,.003,.023,0,y,0));
    green.push(box(.048,.009,.019,0,y+.005,0));
    for(const x of [-.024,-.012,0,.012,.024])
      cream.push(box(.0025,.010,.021,x,y+.005,0));
  }
  for(const side of [-1,1]){
    cream.push(box(.009,.008,.016,.028*side,.023,0));
  }
  green.push(box(.067,.003,.025,0,.031,0),box(.008,.007,.009,0,.035,0));
  assemble(boat,green,0x15463e);
  assemble(boat,cream,0xe6dfca);
  return boat;
}

function junk(){
  const boat=new Group();
  const wood:BufferGeometry[]=[vessel(.057,.019)];
  const cloth:BufferGeometry[]=[];
  for(const [x,h,w] of [[-.009,.073,.026],[.014,.052,.018]]){
    wood.push(box(.002,h,.002,x,h/2,0));
    const sail=new Shape();
    sail.moveTo(-.4*w,.014);
    sail.lineTo(-.26*w,h);
    sail.quadraticCurveTo(.93*w,h*.92,.56*w,.019);
    sail.lineTo(-.4*w,.014);
    cloth.push(new ShapeGeometry(sail).rotateY(Math.PI).translate(x,0,0));
    for(const fraction of [.42,.63,.82]){
      wood.push(box(w*.83,.0016,.0016,x-.09*w,h*fraction,-.001));
    }
  }
  assemble(boat,wood,0x493834);
  assemble(boat,cloth,0x9f4036);
  return boat;
}

export class VictoriaHarbour extends Group {
  private ferry=starFerry();
  private sailboat=junk();
  private sea:MeshStandardMaterial;
  private lamps:MeshStandardMaterial;

  constructor(){
    super();
    // Extend the water under the shores, with a curved harbour mouth to the west.
    const bay=new Shape();
    bay.moveTo(.002,-.003);
    bay.lineTo(.227,-.108);
    bay.lineTo(.212,-.181);
    bay.lineTo(.008,-.179);
    bay.bezierCurveTo(-.062,-.157,-.052,-.038,.002,-.003);
    this.sea=assemble(this,[new ExtrudeGeometry(bay,{depth:.061,bevelEnabled:false})
      .rotateX(-Math.PI/2).translate(0,-.062,0)],0x284d63);
    const slate:BufferGeometry[]=[],blue:BufferGeometry[]=[],silver:BufferGeometry[]=[];
    const ribs:BufferGeometry[]=[],lit:BufferGeometry[]=[];
    const finishes=[slate,blue,silver];
    for(const [x,z,w,d,h,tone] of blocks){
      finishes[tone].push(box(w,h,d,x,h/2+.005,z));
      if(h>.075)slate.push(box(w*.66,.007,d*.63,x,h+.008,z));
      if(tone!==0)lit.push(box(w*.55,.003,.001,x,h*.72,z-d/2-.0003));
    }

    // Two IFC: a fluted shaft with stepped shoulders and a split crown.
    const profile=[[.018,0],[.018,.194],[.016,.225],[.016,.244],[.012,.267],[0,.267]];
    silver.push(new LatheGeometry(profile.map(([r,y])=>new Vector2(r,y)),16)
      .scale(1.08,1,.87).translate(ifc.x,0,ifc.z));
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5;
      const rib=new CylinderGeometry(.0014,.0019,.248,6)
        .rotateZ(.019).translate(.017,.139+.006*Math.cos(a*2),0)
        .rotateY(a).scale(1.08,1,.87).translate(ifc.x,0,ifc.z);
      blue.push(rib);
      ribs.push(new CylinderGeometry(.0015,.0022,.028,6)
        .translate(.011,.267+.006*Math.cos(a*2),0).rotateY(a).translate(ifc.x,0,ifc.z));
    }
    // Bank of China Tower: staggered wedge cuts and structural X bracing.
    for(const sign of [-1,1]){
      const tower=new BoxGeometry(.019,.196,.032);
      const p=tower.attributes.position;
      for(let j=0;j<p.count;j++){
        if(p.getY(j)>0)p.setY(j,.108+sign*.015+p.getX(j)*1.55+p.getZ(j)*.45);
      }
      tower.computeVertexNormals();
      (sign===1?blue:slate).push(tower.translate(bank.x+sign*.0095,.100,bank.z));
      ribs.push(box(.0024,.079,.0024,bank.x+.010+sign*.005,.226,bank.z+.011));
      for(let floor=0;floor<3;floor++){
        ribs.push(new BoxGeometry(.0033,.069,.003).rotateZ(sign*.55)
          .translate(bank.x,.038+.058*floor,bank.z-.0165));
      }
    }
    ribs.push(new BoxGeometry(.003,.035,.003).rotateZ(-.57)
      .translate(bank.x+.0095,.200,bank.z-.0165));

    // Peak Tower and the low-rise Kowloon shore.
    slate.push(box(.024,.032,.020,peak.x,peak.y+.002,peak.z));
    const bowl=[[.009,.010],[.020,.013],[.029,.021],[.033,.032],[0,.032]];
    silver.push(new LatheGeometry(bowl.map(([r,y])=>new Vector2(r,y)),24)
      .scale(1,1,.53).translate(peak.x,peak.y,peak.z));
    ribs.push(new CylinderGeometry(.034,.033,.003,24).scale(1,1,.53)
      .translate(peak.x,peak.y+.033,peak.z));
    for(const [x,z,w,d,h] of kowloon)blue.push(box(w,h,d,x,h/2+.005,z));
    const brick=[box(.016,.057,.015,clock.x,.033,clock.z)];
    for(const y of [.015,.051,.065])ribs.push(box(.020,.003,.019,clock.x,y,clock.z));
    ribs.push(new CylinderGeometry(.003,.013,.014,4).rotateY(Math.PI/4)
      .translate(clock.x,.073,clock.z));
    lit.push(new CylinderGeometry(.005,.005,.002,14).rotateX(Math.PI/2)
      .translate(clock.x,.058,clock.z-.008));
    assemble(this,brick,0x865548);
    assemble(this,slate,0x334c61);
    assemble(this,blue,0x58738b);
    assemble(this,silver,0x8fa4b2);
    assemble(this,ribs,0xc0c9ca);
    this.lamps=assemble(this,lit,0xe5c99c);
    this.lamps.emissive.setHex(0xffcf85);
    this.add(this.ferry,this.sailboat);
    this.updateHarbour(0);
  }

  updateHarbour(now:number){
    const t=.5+.5*Math.sin(now*.00023);
    this.ferry.position.set(.038+.034*t,0,.134-.029*t);
    this.ferry.rotation.y=.705;
    this.sailboat.position.set(-.008+.006*Math.sin(now*.00033),0,.098+.004*Math.cos(now*.00042));
    this.sailboat.rotation.z=.034*Math.sin(now*.00093);
    this.sea.roughness=.41+.07*Math.cos(now*.00065);
    this.lamps.emissiveIntensity=.22+.07*Math.sin(now*.00045);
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

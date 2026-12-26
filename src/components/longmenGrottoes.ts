import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry,
  Group, LatheGeometry, Mesh, Path, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2
} from "three";
import {assemble} from "./landmark";
import {curve,halfWidth,level,longmen,reach,riverZ,trees} from "./henan";

function arch(x:number,y:number,r:number,h:number){
  const hole=new Path();
  hole.moveTo(x-r,y);
  hole.lineTo(x+r,y);
  hole.lineTo(x+r,y+h-r);
  hole.absarc(x,y+h-r,r,0,Math.PI,false);
  hole.closePath();
  return hole;
}

function carveCliff(group:Group){
  const ridge=new Shape();
  ridge.moveTo(-.195,0);
  for(const [x,y] of [
    [-.202,.086],[-.194,.159],[-.198,.211],[-.18,.223],[-.164,.22],[-.154,.239],
    [-.13,.244],[-.107,.267],[-.078,.262],[-.059,.284],[-.027,.288],[-.014,.299],
    [.017,.293],[.04,.3],[.055,.286],[.088,.281],[.108,.254],[.144,.259],
    [.152,.246],[.178,.241],[.19,.217],[.201,.148],[.196,.094],[.202,0]
  ])ridge.lineTo(x,y);
  ridge.closePath();
  // A flat recess keeps long triangles in the rear wall behind the nimbus.
  const rear=new ExtrudeGeometry(ridge,{depth:.017,bevelEnabled:false}).translate(0,0,-.063);
  ridge.holes.push(arch(0,.03,.094,.236));
  for(const side of [-1,1])ridge.holes.push(arch(.14*side,.036,.038,.139));
  for(const [x,y,r,h] of [
    [-.17,.181,.011,.023],[-.133,.184,.015,.038],[-.105,.221,.009,.022],
    [-.076,.24,.008,.018],[.084,.231,.01,.024],[.115,.188,.012,.033],
    [.144,.201,.009,.022],[.168,.181,.012,.028]
  ])ridge.holes.push(arch(x,y,r,h));
  const face=new ExtrudeGeometry(ridge,{depth:.046,curveSegments:14,bevelEnabled:false});
  const p=face.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),d=p.getZ(i);
    const erosion=.004*Math.sin(116*x+13*y)+.003*Math.cos(71*x-32*y);
    p.setZ(i,d===0 ? -.046 : curve(x)+erosion);
  }
  face.computeVertexNormals();
  assemble(group,[rear],0x293b48);
  assemble(group,[face],0x617787);
}

// A shallow relief with a flame-edged mandorla and a separate circular nimbus.
function mandorla(){
  const outline=new Shape();
  outline.moveTo(0,.251);
  for(const side of [1,-1]){
    const points=[[.023,.228],[.029,.232],[.044,.209],[.051,.214],[.061,.186],
      [.069,.19],[.07,.161],[.077,.166],[.073,.136],[.081,.14],[.07,.102],
      [.075,.098],[.057,.061],[0,.046]];
    if(side<0)points.reverse();
    for(const [x,y] of points)outline.lineTo(x*side,y);
  }
  outline.closePath();
  return new ShapeGeometry(outline).translate(0,0,-.032);
}

function oval(x:number,y:number,z:number,w:number,h:number,d:number){
  return new SphereGeometry(1,20,14).scale(w,h,d).translate(x,y,z);
}

function carving(group:Group){
  const figure:BufferGeometry[]=[], attendants:BufferGeometry[]=[];
  // Continuous robe profile narrows from the shoulders into the neck.
  const robe=new LatheGeometry([
    [.054,.059],[.061,.075],[.045,.105],[.05,.128],[.055,.14],
    [.047,.148],[.022,.155],[.016,.161],[.015,.174]
  ].map(([r,y])=>new Vector2(r,y)),32).scale(1,1,.58);
  figure.push(robe,oval(0,.188,.005,.032,.038,.03),
    oval(0,.22,.001,.022,.014,.022),oval(0,.071,.017,.077,.022,.041));
  for(const s of [-1,1]){
    figure.push(oval(s*.031,.182,.005,.005,.014,.006),
      oval(s*.05,.118,.004,.014,.033,.016),
      oval(s*.033,.094,.029,.032,.012,.014),
      oval(s*.034,.078,.033,.041,.016,.024));
    for(const [x,h] of [[.121,.116],[.158,.101]]){
      const z=curve(x)-.012;
      attendants.push(new CylinderGeometry(.011,.016,h-.029,12).scale(1,1,.76)
        .translate(s*x,.039+(h-.029)/2,z),
        oval(s*x,.039+h-.037,z,.016,.012,.012),
        oval(s*x,.039+h-.016,z,.011,.015,.011));
    }
  }
  assemble(group,figure,0xa2b3bc);
  assemble(group,attendants,0x879da9);
  assemble(group,[new BoxGeometry(.159,.027,.076).translate(0,.043,.007),
    new BoxGeometry(.181,.009,.082).translate(0,.03,.007)],0x788e9c);
  assemble(group,[mandorla()],0x796f60);
  assemble(group,[new TorusGeometry(.045,.0035,8,48).translate(0,.176,-.026)],0xd4bd93);
}

export class LongmenGrottoes extends Group {
  private water;
  constructor(){
    super();
    this.position.set(longmen.x,0,longmen.z);
    carveCliff(this);
    carving(this);
    const path:BufferGeometry[]=[],trunks:BufferGeometry[]=[],leaves:BufferGeometry[]=[];
    for(let i=0;i<16;i++){
      const x=-.18+i*.0225,a=curve(x),b=curve(x+.0225);
      path.push(new BoxGeometry(Math.hypot(.0225,b-a)+.0008,.009,.014)
        .rotateY(-Math.atan2(b-a,.0225)).translate(x+.01125,.015,.053+(a+b)/2));
    }
    for(const [x,z,h] of trees){
      trunks.push(new CylinderGeometry(.002,.004,h,8).translate(x,h/2+.008,z));
      leaves.push(new DodecahedronGeometry(1).scale(.015,.019,.013).translate(x,.008+h,z));
    }
    assemble(this,path,0xb6a68e);
    assemble(this,trunks,0x52606a);
    assemble(this,leaves,0x405c57);
    const waterline=new Shape();
    waterline.moveTo(-reach,-riverZ(-reach));
    for(const side of [-1,1])for(let i=1;i<=64;i++){
      const x=side*reach*(1-i/32);
      waterline.lineTo(x,-riverZ(x)-side*halfWidth(x));
    }
    const river=new ShapeGeometry(waterline).rotateX(-Math.PI/2).translate(0,level,0);
    this.water=assemble(this,[river],0x3b5c6e);
    this.water.metalness=.12;
    this.updateRiver(0);
  }
  updateRiver(now:number){
    this.water.roughness=.51+.045*Math.sin(2*Math.PI*now/15500);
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

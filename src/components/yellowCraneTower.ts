import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, DoubleSide, SphereGeometry
} from "three";
import {assemble} from "./landmark";
import {halfWidth,houses,reach,riverZ,trees,waterLevel,wuhan} from "./hubei";

const turn=2*Math.PI;
const corners=[[-.72,1],[.72,1],[1,.72],[1,-.72],[.72,-1],[-.72,-1],[-1,-.72],[-1,.72]];

// Follow the clipped square through each course. Broad faces dip in the
// middle, while the short diagonal faces carry the upturned corners.
function courses(rows:[number,number,number][]){
  const positions:number[]=[],indices:number[]=[];
  const steps=6,n=corners.length*steps;
  for(const [row,[radius,y,lift]] of rows.entries()){
    for(let i=0;i<n;i++){
      const side=Math.floor(i/steps),t=i%steps/steps;
      const [a,b]=corners[side],[c,d]=corners[(side+1)%8];
      const curl=side%2 ? 1+.12*Math.sin(Math.PI*t) : (2*t-1)**4;
      positions.push(radius*(a+(c-a)*t),y+lift*curl,radius*(b+(d-b)*t));
      if(row){
        const u=(row-1)*n+i,v=(row-1)*n+(i+1)%n;
        indices.push(u,v,u+n,v,v+n,u+n);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class YellowCraneTower extends Group {
  private water=new MeshStandardMaterial({color:0x395d70,roughness:.49,metalness:.12});
  private sailboat=new Group();

  constructor(){
    super();
    this.position.set(wuhan.x,0,wuhan.z);
    const roofs:BufferGeometry[]=[],shade:BufferGeometry[]=[],walls:BufferGeometry[]=[];
    const stone:BufferGeometry[]=[],wood:BufferGeometry[]=[],leaves:BufferGeometry[]=[];
    stone.push(new BoxGeometry(.108,.037,.108).translate(0,.016,0),
      new BoxGeometry(.115,.008,.115).translate(0,.037,0));
    for(let i=0;i<5;i++){
      const y=.041+i*.044,r=.079-i*.006,w=r*.62;
      walls.push(courses([[w,y-.003,0],[w,y+.028,0]]));
      for(const [x,z] of corners){
        wood.push(new CylinderGeometry(.0045,.005,.031,8).translate(x*(w+.003),y+.012,z*(w+.003)));
      }
      shade.push(courses([[w,y+.022,0],[r*.96,y+.024,.014],[r,y+.033,.014]]));
      const top=i===4;
      roofs.push(courses([[r,y+.033,.014],[r,y+.039,.014],[r*.8,y+.039,.005],
        [r*.66,y+.041,.001],[top ? .005 : w-.006,y+(top ? .067 : .046),0]]));
    }
    assemble(this,roofs,0x93774e);
    assemble(this,shade,0x382f29);
    assemble(this,walls,0xb7ad96);
    assemble(this,[
      new SphereGeometry(.009,16,10).translate(0,.289,0),
      new SphereGeometry(.006,16,10).translate(0,.301,0),
      new CylinderGeometry(.001,.003,.01,10).translate(0,.309,0)
    ],0xf2dfbc);

    const cottages:BufferGeometry[]=[];
    for(const [x,z] of houses){
      stone.push(new BoxGeometry(.03,.032,.023).translate(x,.012,z));
      for(const side of [-1,1]){
        cottages.push(new BoxGeometry(.038,.006,.019).rotateX(side*.5)
          .translate(x,.031,z+side*.008));
      }
    }
    for(const [x,z,h] of trees){
      wood.push(new CylinderGeometry(.002,.004,h,7).translate(x,h/2,z));
      leaves.push(new DodecahedronGeometry(1).scale(.016,h*.44,.015).translate(x,h,z));
    }
    assemble(this,stone,0xaba696);
    assemble(this,cottages,0x475d6b);
    assemble(this,wood,0x804139);
    assemble(this,leaves,0x435f57);

    const outline=new Shape();
    outline.moveTo(-reach,riverZ(-reach));
    for(const side of [-1,1])for(let i=1;i<=64;i++){
      const x=side*reach*(1-i/32);
      outline.lineTo(x,riverZ(x)+side*halfWidth(x));
    }
    const river=new ShapeGeometry(outline).rotateX(Math.PI/2).translate(0,waterLevel,0);
    this.water.side=DoubleSide;
    this.add(new Mesh(river,this.water));

    const sail=new Shape();
    sail.moveTo(-.008,.009);sail.lineTo(-.008,.058);
    sail.quadraticCurveTo(.013,.033,.025,.011);sail.closePath();
    const canvas=assemble(this.sailboat,[new ShapeGeometry(sail)],0xe3d7bc);
    canvas.side=DoubleSide;
    assemble(this.sailboat,[
      new CylinderGeometry(.014,.01,.009,10).scale(2.05,1,.68),
      new CylinderGeometry(.0015,.002,.062,7).translate(-.009,.03,0)
    ],0x694e3a);
    this.add(this.sailboat);
    this.updateRiver(0);
  }

  updateRiver(now:number){
    const a=turn*now/28000,x=-.065+.016*Math.sin(a);
    this.water.roughness=.49+.045*Math.sin(1.7*a);
    this.sailboat.position.set(x,waterLevel+.002,riverZ(x));
    this.sailboat.rotation.y=-Math.atan(.33*Math.cos(30*x+.55)-.045);
  }
}

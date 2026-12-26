import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group,
  InstancedMesh, Matrix4, Mesh, SphereGeometry, Vector3, Quaternion
} from "three";
import {assemble} from "./landmark";
import {courtLevel,hallZ,pavilions,shenyang} from "./liaoning";

const turn=2*Math.PI;
const ochre=0x9e8054,green=0x304f50,red=0x773d36,stone=0xa49e8e;

// Each course specifies the half widths, elevation and rise at the corners.
// The octagonal roof terminates in a point, the square one in a short ridge.
function roof(sides:4|8, rows:number[][],z=0){
  const positions:number[]=[],indices:number[]=[];
  const steps=sides===8?6:4,n=sides*steps;
  for(const [row,[w,d,h,lift]] of rows.entries()){
    for(let i=0;i<n;i++){
      const a=(Math.floor(i/steps)+.5)*turn/sides,b=a+turn/sides,t=(i%steps)/steps;
      const scale=sides===4?Math.SQRT2:1;
      positions.push(w*scale*((1-t)*Math.sin(a)+t*Math.sin(b)),h+lift*(2*t-1)**4,
        z+d*scale*((1-t)*Math.cos(a)+t*Math.cos(b)));
      if(row){
        const l=(row-1)*n+i,r=(row-1)*n+(i+1)%n;
        indices.push(l,r,l+n,r,r+n,l+n);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new Float32BufferAttribute(new Float32Array(rows.length*n*2),2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function eaveLight(group:Group,parts:BufferGeometry[]){
  const light=assemble(group,parts,0x73543b);
  light.emissive.setHex(0xf2dfbc);
  light.emissiveIntensity=.065;
}

function dazhengHall(group:Group){
  const platform:BufferGeometry[]=[],pillars:BufferGeometry[]=[],trim:BufferGeometry[]=[];
  const tiles:BufferGeometry[]=[],lights:BufferGeometry[]=[];
  function octagon(r:number,y:number,h:number){
    return new CylinderGeometry(r,r,h,8,1,false,Math.PI/8).translate(0,y,hallZ);
  }
  platform.push(octagon(.07,.012,.024),octagon(.073,.025,.006));
  for(let i=0;i<5;i++){
    const h=.027-i*.0045;
    platform.push(new BoxGeometry(.039,h,.006).translate(0,h/2,hallZ+.07+i*.006));
  }
  for(let i=0;i<8;i++){
    const a=(i+.5)*turn/8;
    const x=Math.sin(a),z=Math.cos(a);
    platform.push(new CylinderGeometry(.002,.0025,.014,8).translate(.068*x,.034,hallZ+.068*z));
    if(i!==7){
      const b=(i+1)*turn/8;
      platform.push(new BoxGeometry(.052,.0035,.0035).rotateY(b)
        .translate(.063*Math.sin(b),.04,hallZ+.063*Math.cos(b)));
    }
    pillars.push(new CylinderGeometry(.004,.005,.048,10).translate(.049*x,.051,hallZ+.049*z));
  }
  pillars.push(octagon(.039,.05,.045),octagon(.035,.106,.034));
  for(const [r,y,top] of [[.078,.076,0],[.063,.123,1]]){
    lights.push(octagon(r*.76,y-.006,.008));
    trim.push(roof(8,[[r*.65,r*.65,y-.007,0],[r,r,y,.009],[r,r,y+.006,.009]],hallZ));
    const end=top ? .006 : .032;
    const courses=[[r,r,y+.006,.009],[r*.81,r*.81,y+.01,.004],
      [r*.63,r*.63,y+.017,.001],[end,end,y+(top ? .049 : .022),0]];
    tiles.push(roof(8,courses,hallZ));
    // Follow the swept corners with dark glazed ridges.
    for(let i=0;i<8;i++){
      const a=(i+.5)*turn/8;
      const points=courses.map(([w,d,h,lift])=>new Vector3(
        w*Math.sin(a),h+lift,hallZ+d*Math.cos(a)));
      for(let j=1;j<points.length;j++){
        const delta=points[j].clone().sub(points[j-1]);
        const mid=points[j].clone().lerp(points[j-1],.5);
        trim.push(new CylinderGeometry(.0014,.0017,delta.length()+.001,6)
          .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.normalize()))
          .translate(mid.x,mid.y,mid.z));
      }
    }
  }
  assemble(group,platform,stone);
  assemble(group,pillars,red);
  assemble(group,trim,green);
  assemble(group,tiles,ochre);
  eaveLight(group,lights);
  assemble(group,[new SphereGeometry(.009,16,10).translate(0,.175,hallZ),
    new CylinderGeometry(.001,.004,.014,10).translate(0,.188,hallZ)],0xe0c397);
}

function tenPavilions(group:Group){
  // Build one square pavilion and instance each finish across all ten sites.
  const sample=new Group();
  assemble(sample,[new BoxGeometry(.032,.006,.032).translate(0,.003,0)],stone);
  const posts:BufferGeometry[]=[new BoxGeometry(.02,.018,.02).translate(0,.014,0)];
  for(const x of [-.012,.012])for(const z of [-.012,.012]){
    posts.push(new BoxGeometry(.0038,.018,.0038).translate(x,.014,z));
  }
  assemble(sample,posts,red);
  eaveLight(sample,[new BoxGeometry(.029,.004,.029).translate(0,.022,0)]);
  assemble(sample,[
    roof(4,[[.014,.014,.023,0],[.0185,.0185,.024,.003],[.0185,.0185,.027,.003]]),
    new BoxGeometry(.028,.003,.004).translate(0,.042,0)
  ],green);
  assemble(sample,[roof(4,[[.0185,.0185,.027,.003],[.013,.013,.032,0],[.013,0,.042,0]])],ochre);
  const matrix=new Matrix4();
  for(const part of sample.children){
    if(!(part instanceof Mesh))continue;
    const batch=new InstancedMesh(part.geometry,part.material,pavilions.length);
    pavilions.forEach(({x,z},i)=>{
      matrix.makeRotationY(x<0 ? -.26 : .26).setPosition(x,0,z);
      batch.setMatrixAt(i,matrix);
    });
    group.add(batch);
  }
}

export class ShenyangPalace extends Group {
  constructor(){
    super();
    this.position.set(shenyang.x,courtLevel,shenyang.z);
    dazhengHall(this);
    tenPavilions(this);
    const paving:BufferGeometry[]=[],walls:BufferGeometry[]=[],caps:BufferGeometry[]=[];
    // Wide, staggered paving courses and an uninterrupted ceremonial axis.
    for(let i=0;i<10;i++){
      const z=-.026+.022*i,w=.033+.0057*i;
      for(const side of [-1,1]){
        paving.push(new BoxGeometry(w-.001,.004,.021).translate(side*(.011+w/2),.0005,z));
      }
    }
    assemble(this,paving,0x989489);
    assemble(this,[new BoxGeometry(.022,.005,.217).translate(0,.001,.075)],0xbeb59e);
    function wall(x:number,z:number,length:number,angle:number){
      walls.push(new BoxGeometry(length,.016,.006).rotateY(angle).translate(x,.006,z));
      caps.push(new BoxGeometry(length,.003,.008).rotateY(angle).translate(x,.015,z));
    }
    wall(0,-.177,.18,0);
    for(const s of [-1,1]){
      wall(s*.087,-.11,.138,Math.PI/2);
      wall(s*.115,.071,.232,Math.PI/2+s*Math.atan(.25));
    }
    assemble(this,walls,red);
    assemble(this,caps,green);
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

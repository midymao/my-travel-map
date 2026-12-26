import {
  BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, DodecahedronGeometry,
  ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  type Quaternion, Shape, SphereGeometry
} from "three";
import {assemble} from "./landmark";
import {taian} from "./shandong";

const turn=2*Math.PI;

// Join irregular ledges with flat triangles, keeping a continuous climbing face.
function cliff(){
  const outline=[[-.88,.44],[-.53,.84],[-.3,1],[.26,1],[.55,.69],[.84,.61],
    [1,.13],[.89,-.45],[.48,-.75],[.19,-1],[-.55,-.91],[-.94,-.51],[-1,.05]];
  const ledges=[
    [0,-.004,0,.124,.102],[.006,.057,-.008,.112,.089],
    [-.003,.103,-.016,.092,.079],[0,.156,-.013,.078,.058],
    [-.008,.156,-.031,.061,.04],[-.021,.195,-.042,.052,.04],
    [-.026,.224,-.047,.043,.033],[-.026,.224,-.047,0,0]
  ];
  const n=outline.length, points:number[]=[],indices:number[]=[];
  for(const [k,[x,y,z,w,d]] of ledges.entries()){
    for(const [i,[u,v]] of outline.entries()){
      const jag=k>0 && k<7 && i!==2 && i!==3 ? Math.sin(i*13+k*4)*.008 : 0;
      points.push(x+u*w+jag,k===1||k===2||k===5 ? y+jag : y,z+v*d);
      if(k){
        const a=(k-1)*n+i,b=(k-1)*n+(i+1)%n;
        indices.push(a,b,a+n,b,b+n,a+n);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(points,3));
  geo.setIndex(indices);
  const rock=geo.toNonIndexed();
  geo.dispose();
  rock.computeVertexNormals();
  return rock;
}

// Narrow granite buttresses interrupt the silhouette on either side of the path.
function buttresses(){
  return [
    [-.09,.034,.039,.113],[-.065,.057,.032,.084],[-.07,-.024,.028,.193],
    [.069,.045,.027,.128],[.099,.018,.034,.085],[.058,-.03,.036,.164]
  ].map(([x,z,w,h],i)=>{
    const rock=new DodecahedronGeometry(1).rotateY(i*1.7);
    rock.deleteAttribute("uv");
    const p=rock.getAttribute("position");
    for(let j=0;j<p.count;j++){
      const t=(p.getY(j)+1)/2;
      p.setXYZ(j,x*(1-.18*t)+w*p.getX(j),h*(t-.08),z+p.getZ(j)*w*.85);
    }
    rock.computeVertexNormals();
    return rock;
  });
}

// Broad flights with solid risers rather than hundreds of thin steps.
function staircase(){
  const points:number[]=[],indices:number[]=[];
  function path(t:number){
    return [.022*Math.sin(t*turn)*Math.sin(t*Math.PI),.128-.075*t];
  }
  for(let i=0;i<12;i++){
    const [a,b]=path(i/12),[c,d]=path((i+1)/12);
    const y=.01+.15*(i+1)/12;
    const k=points.length/3;
    for(const [x,z] of [[a,b],[c,d]]){
      for(const h of [0,y])points.push(x-.016,h,z,x+.016,h,z);
    }
    for(const [p,q,r,s] of [[0,1,2,3],[2,3,6,7],[4,0,6,2],[1,5,3,7]]){
      indices.push(k+p,k+q,k+r,k+q,k+s,k+r);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(points,3));
  geo.setIndex(indices);
  const steps=geo.toNonIndexed();
  geo.dispose();
  steps.computeVertexNormals();
  return steps;
}

function roof(width:number,depth:number,x:number,y:number,z:number){
  const tile=new CylinderGeometry(.42,1,.02,4,2,false,Math.PI/4).scale(width*1.414,1,depth*1.414);
  const p=tile.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.01;
    p.setY(i,t+.005*Math.abs(p.getX(i)*p.getZ(i))/(width*depth));
  }
  tile.computeVertexNormals();
  return tile.translate(x,y,z);
}

function halo(){
  const geo=new CircleGeometry(.059,48);
  const colors:number[]=[];
  for(let i=0;i<geo.getAttribute("position").count;i++)colors.push(1,1,1,i===0 ? 1 : 0);
  geo.setAttribute("color",new Float32BufferAttribute(colors,4));
  return new Mesh(geo,new MeshBasicMaterial({
    color:0xffb870,vertexColors:true,transparent:true,depthWrite:false,opacity:.36
  }));
}

export class MountTai extends Group {
  private dawn=new Group();
  private glow=halo();
  private clouds=[new Group(),new Group()];

  constructor(){
    super();
    this.position.set(taian.x,0,taian.z);
    assemble(this,[cliff(),...buttresses()],0x526a7d);
    assemble(this,[staircase()],0xc5b99f);
    assemble(this,[
      new BoxGeometry(.098,.012,.04).translate(0,.154,.033),
      new BoxGeometry(.069,.012,.048).translate(-.026,.223,-.047),
      new BoxGeometry(.05,.023,.033).translate(-.026,.239,-.047)
    ],0xb5ae9c);

    // Open arch at the head of the ascent.
    const gate=new Shape();
    gate.moveTo(-.039,0);gate.lineTo(-.018,0);gate.lineTo(-.018,.018);
    gate.absarc(0,.018,.018,Math.PI,0,true);
    gate.lineTo(.018,0);gate.lineTo(.039,0);gate.lineTo(.039,.044);
    gate.lineTo(-.039,.044);gate.closePath();
    assemble(this,[new ExtrudeGeometry(gate,{depth:.024,bevelEnabled:false,curveSegments:10})
      .translate(0,.16,.024)],0x8f4841);
    assemble(this,[
      roof(.052,.026,0,.204,.036),roof(.039,.026,-.026,.25,-.047),
      new BoxGeometry(.102,.006,.046).translate(0,.203,.036),
      new BoxGeometry(.074,.006,.043).translate(-.026,.25,-.047)
    ],0x354d61);

    const bark:BufferGeometry[]=[],needles:BufferGeometry[]=[];
    for(const [x,y,z] of [[-.074,.069,.057],[.07,.098,.039],[-.063,.164,.005],[.088,.039,.062]]){
      bark.push(new CylinderGeometry(.002,.004,.049,7).translate(x,y-.003,z));
      needles.push(new DodecahedronGeometry(1).scale(.022,.01,.016).translate(x,y+.022,z),
        new DodecahedronGeometry(1).scale(.014,.008,.012).translate(x+.006,y+.033,z));
    }
    assemble(this,bark,0x55463e);
    assemble(this,needles,0x334e4c);
    for(const cloud of this.clouds){
      const mist=assemble(cloud,[
        new SphereGeometry(1,16,8).scale(.041,.004,.014),
        new SphereGeometry(1,16,8).scale(.022,.006,.012).translate(-.012,.002,.002)
      ],0xb8c9d1);
      mist.transparent=true;
      mist.opacity=.58;
      mist.depthWrite=false;
      this.add(cloud);
    }
    this.dawn.position.set(.07,.228,-.085);
    const sun=new Mesh(new CircleGeometry(.026,48),new MeshBasicMaterial({color:0xffce91}));
    sun.position.z=.001;
    this.dawn.add(this.glow,sun);
    this.add(this.dawn);
    this.updateSky(0);
  }

  faceCamera(rotation:Quaternion,camera:Quaternion){
    this.dawn.quaternion.copy(rotation).invert().multiply(camera);
  }

  updateSky(now:number){
    const a=turn*now/42000;
    this.clouds.forEach((cloud,i)=>{
      const t=.54*Math.sin(a+i*2);
      cloud.position.set((i ? .101 : -.09)*Math.cos(t),i ? .137 : .109,.03+.04*Math.sin(t));
      cloud.rotation.y=t*.55;
    });
    this.glow.material.opacity=.36+.08*Math.sin(turn*now/8500);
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

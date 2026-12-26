import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Path, Shape, ShapeGeometry,
  SphereGeometry, TorusGeometry
} from "three";
import {assemble} from "./landmark";
import {gate, path, pavilion, pond, rocks, shoreline} from "./jiangsu";

const turn=2*Math.PI;

// Interpolate along six straight edges. The corners rise most at the outer lip.
function sweptRoof(){
  const vertices:number[]=[], triangles:number[]=[];
  const profile=[
    [.002,.102,0],[.052,.099,.004],[.085,.093,.021],
    [.085,.102,.021],[.064,.106,.011],[.036,.122,.005],[.008,.159,0]
  ];
  const steps=8, count=6*steps;
  for(const [row,[r,y,lift]] of profile.entries()){
    for(let i=0;i<count;i++){
      const a=(Math.floor(i/steps)+.5)*turn/6,b=a+turn/6,t=i%steps/steps;
      vertices.push(r*((1-t)*Math.sin(a)+t*Math.sin(b)),y+lift*(2*t-1)**2,
        r*((1-t)*Math.cos(a)+t*Math.cos(b)));
      if(row){
        const u=(row-1)*count+i,v=(row-1)*count+(i+1)%count;
        triangles.push(u,v,u+count,v,v+count,u+count);
      }
    }
  }
  const roof=new BufferGeometry();
  roof.setAttribute("position",new Float32BufferAttribute(vertices,3));
  roof.setIndex(triangles);
  roof.computeVertexNormals();
  return roof.translate(pavilion.x,0,pavilion.z);
}

export class SuzhouGarden extends Group {
  private water=new MeshStandardMaterial({color:0x395967,roughness:.52,metalness:.12});

  constructor(){
    super();
    const stone:BufferGeometry[]=[], timber:BufferGeometry[]=[], tiles:BufferGeometry[]=[];
    const {x,z}=pavilion;
    stone.push(new CylinderGeometry(.064,.069,.023,6).translate(x,.009,z));
    for(let i=0;i<6;i++){
      const a=(i+.5)*turn/6;
      timber.push(new CylinderGeometry(.005,.006,.085,10)
        .translate(x+.051*Math.sin(a),.062,z+.051*Math.cos(a)));
    }
    assemble(this,[sweptRoof()],0x405c72);
    assemble(this,[
      new SphereGeometry(.011,16,10).translate(x,.164,z),
      new CylinderGeometry(.001,.005,.016,10).translate(x,.178,z)
    ],0xf2dfbc);

    // Cut a real opening through the wall, with a narrow stone reveal.
    const wall=new Shape();
    wall.moveTo(-.075,-.003); wall.lineTo(-.075,.113);
    wall.lineTo(.075,.113); wall.lineTo(.075,-.003); wall.closePath();
    const hole=new Path();
    hole.absarc(0,.054,.046,0,turn,false);
    wall.holes.push(hole);
    const plaster=new ExtrudeGeometry(wall,{depth:.012,bevelEnabled:false,curveSegments:22});
    assemble(this,[plaster.translate(gate.x,0,gate.z-.006)],0xbab6a8);
    tiles.push(new TorusGeometry(.047,.004,8,44).translate(gate.x,.054,gate.z+.006));
    for(const side of [-1,1]){
      tiles.push(new BoxGeometry(.16,.009,.022).rotateX(side*.44)
        .translate(gate.x,.115,gate.z+side*.009));
    }
    assemble(this,tiles,0x445b6a);

    for(const [i,[a,b]] of path.entries()){
      stone.push(new BoxGeometry(.017,.026,.017).translate(a,.006,b));
      if(!i)continue;
      const [u,v]=path[i-1];
      stone.push(new BoxGeometry(Math.hypot(a-u,b-v)+.009,.009,.023)
        .rotateY(Math.atan2(v-b,a-u)).translate((a+u)/2,.017,(b+v)/2));
    }
    assemble(this,stone,0xa8a698);

    const crags=rocks.map(([a,b,w,h],i)=>{
      const rock=new DodecahedronGeometry(1,0).rotateY(i*1.9);
      const pos=rock.getAttribute("position");
      for(let j=0;j<pos.count;j++){
        const y=pos.getY(j);
        pos.setX(j,pos.getX(j)*(.8+.29*Math.sin(y*6+i))+y*.23);
      }
      rock.scale(w,h*.67,w*.73).translate(a,h*.38,b);
      rock.computeVertexNormals();
      return rock;
    });
    assemble(this,crags,0x5a6871);

    // A single low pine seen through the moon gate.
    timber.push(new CylinderGeometry(.004,.007,.042,9).rotateZ(-.28).translate(.245,.019,.165));
    assemble(this,timber,0x85483e);
    assemble(this,[
      new DodecahedronGeometry(1).scale(.029,.016,.02).translate(.254,.041,.165),
      new DodecahedronGeometry(1).scale(.021,.012,.017).translate(.231,.032,.168)
    ],0x435f59);

    const outline=new Shape();
    for(let i=0;i<96;i++){
      const a=i*turn/96,r=shoreline(a);
      const u=pond.rx*r*Math.cos(a),v=-pond.rz*r*Math.sin(a);
      if(i)outline.lineTo(u,v); else outline.moveTo(u,v);
    }
    outline.closePath();
    const pool=new ShapeGeometry(outline).rotateX(-Math.PI/2).translate(pond.x,.0004,pond.z);
    this.add(new Mesh(pool,this.water));
  }

  updateReflection(now:number){
    this.water.roughness=.52+.045*Math.sin(turn*now/14500);
  }
}

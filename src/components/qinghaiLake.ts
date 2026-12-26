import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Group, Mesh, type MeshStandardMaterial,
  Shape, ShapeGeometry, SphereGeometry, Vector2
} from "three";
import { assemble } from "./landmark";
import { basin, peaks, shore, tents, yaks } from "./qinghai";

function oval(w:number,h:number,d:number){
  return new SphereGeometry(1,10,7).scale(w,h,d);
}

export class QinghaiLake extends Group {
  private water:MeshStandardMaterial;
  private strings:Group[]=[];

  constructor(){
    super();
    this.position.set(basin.x,basin.y,basin.z);
    const lake=new Shape(shore.map(([x,z])=>new Vector2(x,-z)));
    this.water=assemble(this,[new ShapeGeometry(lake).rotateX(-Math.PI/2).translate(0,-.006,0)],0x388398);

    const rock:BufferGeometry[]=[],snow:BufferGeometry[]=[],wool:BufferGeometry[]=[];
    const linen:BufferGeometry[]=[],timber:BufferGeometry[]=[],fields:BufferGeometry[]=[];
    for(const [x,z,r,h] of peaks){
      // Shared facet angles keep the snow line continuous across the two slopes.
      const slope=(top:number,bottom:number,height:number,y:number)=>{
        const geo=new CylinderGeometry(top,bottom,height,7).scale(1,1,.57).translate(x,y,z);
        const p=geo.attributes.position;
        for(let i=0;i<p.count;i++){
          const v=p.getY(i)/h;
          p.setX(i,p.getX(i)+v*r*.28);
          if(v>.1 && v<.9)p.setY(i,p.getY(i)+.006*Math.cos(147*p.getX(i)+80*p.getZ(i)));
        }
        geo.computeVertexNormals();
        return geo;
      };
      rock.push(slope(r*.48,r,h*.52+.004,h*.26-.002));
      snow.push(slope(.003,r*.48,h*.48,h*.76));
    }
    for(const [x,z,r] of tents){
      linen.push(new CylinderGeometry(r*.87,r,.017,12).translate(x,.007,z),
        new CylinderGeometry(.002,r*.95,.019,12).translate(x,.025,z));
      timber.push(new BoxGeometry(.011,.015,.004).translate(x,.007,z+r*.94));
    }
    for(const [i,[x,z]] of yaks.entries()){
      const side=i%2 ? -1 : 1;
      wool.push(oval(.019,.013,.010).translate(x,.019,z),
        oval(.012,.008,.009).translate(x+.007*side,.025,z),
        oval(.008,.009,.008).translate(x+.019*side,.014,z+.003));
      for(const sign of [-1,1]){
        wool.push(new CylinderGeometry(.005,.003,.016,6).translate(x+.011*sign,.007,z));
        linen.push(new CylinderGeometry(.001,.003,.012,6).rotateX(sign*.72)
          .translate(x+.021*side,.022,z+.003+sign*.009));
      }
    }
    for(let i=0;i<3;i++){
      fields.push(new BoxGeometry(.016,.005,.069-i*.009).rotateY(-.26)
        .translate(-.180+i*.020,.001,-.038-i*.006));
    }
    for(const [x,z] of [[-.062,-.026],[-.027,-.012],[.030,.024]]){
      for(const sign of [-1,1])snow.push(oval(.010,.0018,.003)
        .rotateZ(sign*.4).translate(x+.008*sign,.013,z));
    }

    // Three strings share the mast on the cairn. Each swings around its own cord.
    for(let i=0;i<5;i++)rock.push(oval(.020-.003*i,.005,.014-.002*i)
      .translate(.045+i%2*.002,.004+i*.006,.140));
    timber.push(new CylinderGeometry(.0016,.0023,.069,7).translate(.045,.0345,.140));
    for(const [x,z] of [[-.055,.153],[.151,.160],[.158,.106]]){
      const line=new Group();
      line.position.set(.045,.067,.140);
      const length=Math.hypot(x-.045,z-.140,.044);
      line.rotation.order="YXZ";
      line.rotation.y=Math.atan2(.140-z,x-.045);
      line.rotation.z=-Math.asin(.044/length);
      timber.push(new CylinderGeometry(.0014,.0017,.024,6).translate(x,.012,z));
      const cloth=new Group();
      const palette=[0x456b95,0xd7d2bd,0xa74936,0x467967,0xc69d40].map(hex=>new Color(hex));
      const banners=palette.map((_,i)=>new BoxGeometry(length*.166,.020,.002)
        .translate(length*(i+.5)/5,-.010,0));
      assemble(cloth,banners,0xffffff);
      const color=(cloth.children[0] as Mesh).geometry.attributes.color;
      for(let i=0;i<color.count;i++){
        const rgb=palette[Math.floor(i*palette.length/color.count)];
        color.setXYZ(i,rgb.r,rgb.g,rgb.b);
      }
      assemble(line,[new BoxGeometry(length,.002,.002).translate(length/2,0,0)],0x594c40);
      line.add(cloth);
      this.strings.push(cloth);
      this.add(line);
    }
    assemble(this,rock,0x647785);
    assemble(this,snow,0xd6e0df);
    assemble(this,linen,0xe1d9c4);
    assemble(this,wool,0x392f2d);
    assemble(this,timber,0x534138);
    assemble(this,fields,0xc9a44a);
    this.updateLake(0);
  }

  updateLake(now:number){
    this.water.roughness=.41+.075*Math.sin(now*.00069);
    this.strings.forEach((cloth,i)=>cloth.rotation.x=-.32+.18*Math.sin(now*.00161+i*.65));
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

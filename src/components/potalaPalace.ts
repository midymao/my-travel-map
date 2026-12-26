import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh,
  Mesh, MeshStandardMaterial, Object3D, SphereGeometry
} from "three";
import { assemble } from "./landmark";
import { marpoRi } from "./tibet";

function block(w:number,h:number,d:number,x:number,y:number,z:number){
  return new BoxGeometry(w,h,d).translate(x,y,z);
}

// Keep each facade planar so the inset windows follow the batter of the wall.
function battered(w:number,h:number,d:number,inset:number){
  const wall=new BoxGeometry(w,h,d,6,6,1);
  const p=wall.attributes.position;
  for(let i=0;i<p.count;i++){
    const k=(p.getY(i)/h+.5)*2*inset;
    p.setX(i,p.getX(i)*(1-k/w));
    p.setZ(i,p.getZ(i)*(1-k/d));
  }
  wall.computeVertexNormals();
  return wall;
}

export class PotalaPalace extends Group {
  private gold:MeshStandardMaterial;
  private flags:Group[]=[];

  constructor(){
    super();
    this.position.set(marpoRi.x,marpoRi.y,marpoRi.z);
    const white:BufferGeometry[]=[],red:BufferGeometry[]=[],trim:BufferGeometry[]=[];
    const brass:BufferGeometry[]=[],stone:BufferGeometry[]=[];
    const frames:Object3D[]=[];
    // centre X, front face, width, depth, bottom, parapet, window rows, upper count
    const wings=[
      [-.149,.012,.058,.054,.009,.098,2,3],
      [-.111,.024,.063,.076,.031,.128,3,3],
      [-.079,.019,.044,.079,.060,.156,2,2],
      [.073,.016,.051,.081,.052,.164,3,3],
      [.114,.027,.069,.085,.025,.147,3,4],
      [.157,.014,.049,.056,.006,.110,2,2],
      [.115,.045,.050,.034,.007,.073,1,3],
      [-.084,.047,.067,.041,.024,.092,2,4],
      [-.012,.040,.122,.075,.033,.109,2,7]
    ];
    const sanctum=[
      [-.011,.018,.116,.081,.089,.201,3,7],
      [-.054,.029,.037,.058,.104,.180,2,2],
      [.042,.026,.034,.057,.108,.187,2,2]
    ];
    const walls=[...wings,...sanctum];
    for(const wall of walls){
      const [x,z,w,d,base,top,rows,cols]=wall;
      const h=top-base,inset=Math.min(.006,w*.085);
      const facade=battered(w,h,d,inset).translate(x,base+h/2,z-d/2);
      (sanctum.includes(wall)?red:white).push(facade);
      trim.push(block(w-2*inset+.004,.009,d-2*inset+.004,x,top-.004,z-d/2));
      white.push(block(w-2*inset+.005,.0025,d-2*inset+.005,x,top+.001,z-d/2));
      for(let row=0;row<rows;row++){
        const count=Math.max(1,cols-(rows-1-row));
        const y=top-.021-(rows-1-row)*.021;
        const front=z-inset*(y-base)/h;
        for(let j=0;j<count;j++){
          const cx=x+((j+.5)/count-.5)*(w-2*inset);
          if(walls.some(([a,b,width,,lo,hi])=>b>z && Math.abs(cx-a)<width/2 && y>lo && y<hi))continue;
          const frame=new Object3D();
          frame.position.set(cx,y,front+.0009);
          frame.rotation.x=-Math.atan(inset/h);
          frame.updateMatrix();
          frames.push(frame);
        }
      }
    }
    // Bake short directional shadows from adjacent terraces into the wall colours.
    const paint=(parts:BufferGeometry[],color:number)=>{
      assemble(this,parts,color);
      const geo=(this.children[this.children.length-1] as Mesh).geometry;
      const {position:p,color:c}=geo.attributes;
      for(let i=0;i<p.count;i++){
        let light=1;
        for(const [x,z,w,d,base,top] of walls){
          const dy=top-p.getY(i);
          if(dy<=0 || p.getY(i)<base-.01)continue;
          const gap=Math.max(Math.abs(p.getX(i)-x)-w/2,p.getZ(i)-z,z-d-p.getZ(i));
          if(gap<-.0001 || gap>.04)continue;
          if(p.getX(i)>=x-w/2 && p.getZ(i)<=z+.001)
            light=Math.min(light,1-.49*Math.min(1,dy/.026)*Math.max(0,1-Math.max(0,gap)/.034));
        }
        c.setXYZ(i,light,light,light);
      }
    };

    // Hipped lower slopes end in a short gabled ridge.
    for(const [x,z,w,y] of [[-.012,-.004,.056,.204],[-.054,-.003,.033,.183],
      [.046,-.002,.036,.190],[.023,-.043,.034,.204],[-.046,-.045,.030,.204]]){
      const roof=new BoxGeometry(2,1,2,8,1,6);
      const p=roof.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i),v=p.getZ(i);
        const rise=Math.max(0,1-Math.max(Math.abs(v),2*Math.abs(u)-1));
        p.setXYZ(i,x+u*w/2,y+.004+p.getY(i)*.004+w*(.29*rise+.056*(u*v)**2),z+v*w*.34);
      }
      roof.computeVertexNormals();
      const peak=y+.005+.29*w;
      brass.push(roof,block(.59*w,.004,.005,x,peak,z),
        new SphereGeometry(.004,10,6).translate(x,peak+.005,z),
        new CylinderGeometry(.0007,.0025,.009,7).translate(x,peak+.010,z));
    }

    // Switchbacks step into the hillside. Each landing has a continuous parapet.
    for(let i=0;i<4;i++){
      const dir=i%2 ? -1 : 1;
      const z=.077-i*.012;
      for(let j=0;j<7;j++){
        const x=.009+dir*(j-3)*.012;
        const y=.006+.0035*(7*i+j);
        stone.push(block(.0122,.009,.014,x,y-.0045,z));
      }
      stone.push(new BoxGeometry(.086,.015,.013).rotateZ(dir*.283)
        .translate(.009,.007+.0245*i,z));
      white.push(new BoxGeometry(.086,.007,.005).rotateZ(dir*.283)
        .translate(.009,.020+.0245*i,z+.007));
      white.push(block(.008,.018,.018,.009+dir*.041,.025+.0245*i,z-.004));
    }
    white.push(block(.079,.013,.007,.087,.006,.063));
    // Chorten at the east end of the lower wall.
    for(const [r,h,y,end] of [[.014,.010,.005,.014],[.011,.017,.018,.014],[.009,.022,.037,.003]]){
      white.push(new CylinderGeometry(end,r,h,12).translate(.122,y,.059));
    }
    brass.push(new SphereGeometry(.0035,8,6).translate(.122,.050,.059));
    paint(white,0xd5d0c4);
    paint(red,0x7e3b36);
    assemble(this,trim,0x482928);
    assemble(this,stone,0x827567);
    this.gold=assemble(this,brass,0xb59a5e);
    this.gold.metalness=.26;
    const windows=new InstancedMesh(battered(.009,.012,.002,.0008),
      new MeshStandardMaterial({color:0x261f21,roughness:.92}),frames.length);
    frames.forEach((frame,i)=>windows.setMatrixAt(i,frame.matrix));
    this.add(windows);

    const poles:BufferGeometry[]=[];
    for(let k=0;k<3;k++){
      const height=k===1?.036:.022;
      poles.push(new CylinderGeometry(.0013,.0016,height+.006,6)
        .translate(-.135+.043*k,height/2-.002,.068));
    }
    assemble(this,poles,0x564339);
    for(const dir of [-1,1]){
      const cord=new Group(),cloth=new Group();
      cord.position.set(-.092,.036,.068);
      cord.rotation.z=-dir*.315;
      assemble(cord,[block(.046,.0016,.0016,dir*.023,0,0)],0x463738);
      const palette=[0x496784,0xd2c5ab,0xa44e3c,0x54746c,0xbd9c59];
      assemble(cloth,palette.map((_,i)=>block(.008,.012,.002,dir*(.005+i*.009),-.006,0)),0xffffff);
      const c=(cloth.children[0] as Mesh).geometry.attributes.color;
      palette.forEach((hex,j)=>{
        const tint=new Color(hex);
        for(let i=j*c.count/5;i<(j+1)*c.count/5;i++)c.setXYZ(i,tint.r,tint.g,tint.b);
      });
      this.flags.push(cloth);
      cord.add(cloth);
      this.add(cord);
    }
    this.updatePalace(0);
  }

  updatePalace(now:number){
    this.gold.roughness=.57+.06*Math.sin(now*.00068);
    this.flags.forEach((flag,i)=>flag.rotation.x=-.22+.19*Math.sin(now*.0017+i));
  }

  dispose(){
    this.traverse(part=>{
      if(part instanceof Mesh){
        part.geometry.dispose();
        part.material.dispose();
        if(part instanceof InstancedMesh)part.dispose();
      }
    });
    this.clear();
  }
}

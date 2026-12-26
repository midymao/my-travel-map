export const pass={x:.222,z:-.108,ground:.005};
export const dragonHead={x:.331,z:-.047};
export const halfWall=.012;

// A schematic ridge route, kept north of the Beijing and Tianjin cut-outs.
const ridge=[
  [-.21,-.257],[-.17,-.277],[-.143,-.309],[-.096,-.319],
  [-.055,-.288],[.007,-.303],[.056,-.276],[.072,-.25],
  [.12,-.219],[.11,-.178],[.139,-.139],[.17,pass.z],[.18,pass.z]
];
const coast=[[.267,pass.z],[.287,-.101],[.306,-.077],[dragonHead.x,dragonHead.z]];
export const beacons=[ridge[0],ridge[3],ridge[6],ridge[9]];

function route(nodes:number[][]){
  const samples:number[][]=[];
  for(let i=0;i<nodes.length-1;i++){
    const a=nodes[i-1]??nodes[i],b=nodes[i],c=nodes[i+1],d=nodes[i+2]??c;
    const steps=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/.002);
    for(let j=0;j<steps;j++){
      const t=j/steps;
      samples.push(b.map((v,k)=>v+.5*t*((c[k]-a[k])+t*((2*a[k]-5*v+4*c[k]-d[k])
        +t*(3*(v-c[k])+d[k]-a[k])))));
    }
  }
  samples.push(nodes[nodes.length-1]);
  return samples;
}
export const walls=[route(ridge),route(coast)];
// A coarser sampling suffices for soft contact shadows in the terrain worker.
const shadows=walls.flatMap(path=>path.filter((_,i)=>i%5===0));
export function sculptHebei(x:number,z:number,height:number,colors:number[]){
  if(z<-.36||z>-.04||x<-.25)return height;
  const gap=Math.hypot(Math.max(0,Math.abs(x-pass.x)-.055),Math.max(0,Math.abs(z-pass.z)-.032));
  const t=Math.max(0,1-gap/.013);
  let dist=Infinity;
  for(const [a,b] of shadows){
    if(Math.abs(x-a)<.04)dist=Math.min(dist,(x-a)**2+(z-b)**2);
  }
  const shade=1-Math.max(.58*Math.exp(-dist/.0004),.6*Math.exp(-gap*gap/.00025));
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=shade;
  return height+(pass.ground-height)*t*t*(3-2*t);
}

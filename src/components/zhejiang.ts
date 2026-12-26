// Local +Z faces north, so the southern hill sits behind the lake.
export const hangzhou={x:-.0783,z:-.2554};
export const hill={x:-.069,z:-.057};
export const lanterns=[[-.051,.036],[.006,.074],[.059,.026]];
export const dyke=.091;

export function lakeRadius(a:number){
  return 1+.063*Math.sin(3*a+.4)+.05*Math.cos(5*a-.3)+.027*Math.sin(8*a);
}
export const lake={rx:.115,rz:.085,z:.016,level:.005};

export function sculptZhejiang(px:number,pz:number,height:number,colors:number[]){
  const x=hangzhou.x-px,z=hangzhou.z-pz;
  if(Math.abs(x)>.15 || Math.abs(z)>.15)return height;
  const u=x/lake.rx,v=(z-lake.z)/lake.rz;
  const r=Math.hypot(u,v)/lakeRadius(Math.atan2(v,u));
  const dist=Math.hypot(x-hill.x,z-hill.z);
  const bank=Math.min(1,Math.max(0,(1.19-r)/.23));
  const mound=Math.max(0,1-(dist/.054)**2);
  if(!bank && !mound)return height;
  const blend=bank*bank*(3-2*bank);
  const lip=Math.min(1,Math.max(0,(r-.87)/.12));
  const bed=height*(1-blend)+(lake.level-.004+.006*lip)*blend;
  const shade=1-.57*Math.exp(-((dist/.033)**2))-.19*bank*(1-mound);
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=shade;
  return bed+(lake.level+.026-bed)*mound*mound;
}

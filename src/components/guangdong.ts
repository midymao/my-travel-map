// A short schematic reach of the Pearl River, in the Guangzhou relief grid.
export const guangzhou={x:-.023,z:-.061};
export const reach=.099;
export const waterLevel=.003;
export const riverZ=(x:number)=>-.062+.009*Math.sin(30*x-.42);
export const width=(x:number)=>.0165*Math.sqrt(Math.max(0,1-(x/reach)**6));

// Local x, z, width, depth, height. Keep the central sightline clear.
export const blocks=[
  [-.092,-.023,.021,.021,.038],[-.079,.012,.024,.023,.024],
  [.08,.009,.021,.021,.036],[.099,-.019,.018,.021,.022],
  [-.064,-.096,.018,.016,.031],[-.039,-.103,.019,.019,.051],
  [.043,-.091,.021,.021,.035],[.073,-.086,.019,.017,.047]
] as const;

export function sculptGuangdong(px:number,pz:number,height:number,colors:number[]){
  const x=px-guangzhou.x,z=pz-guangzhou.z;
  if(Math.abs(x)>.13 || z<-.132 || z>.059)return height;
  const tower=Math.min(1,(.076-Math.hypot(x,z*1.44))/.015);
  let influence=Math.max(0,tower);
  const distance=Math.abs(z-riverZ(x))-width(x);
  influence=Math.max(influence,Math.min(1,(.018-distance)/.016,(reach+.014-Math.abs(x))/.015));
  let shade=1-.53*Math.exp(-((x/.053)**2+(z/.038)**2));
  for(const [u,v,w,d] of blocks){
    const dx=Math.max(0,Math.abs(x-u)-w/2),dz=Math.max(0,Math.abs(z-v)-d/2);
    const gap=dx*dx+dz*dz;
    influence=Math.max(influence,Math.min(1,(.0004-gap)/.00037));
    shade-=.44*Math.exp(-gap/.00009);
  }
  if(!influence)return height;
  const t=influence;
  const edge=t*t*(3-2*t);
  const bed=Math.min(1,Math.max(0,(.006-distance)/.011),Math.max(0,(reach+.005-Math.abs(x))/.01));
  shade-=.36*bed;
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=1+(shade-1)*edge;
  return height+(waterLevel+.0025-.006*bed-height)*edge;
}

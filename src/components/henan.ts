// The display-scale cliff sits just south of Luoyang in the Henan relief grid.
export const longmen={x:-.164,z:-.067};
export const trees=[[-.181,.076,.046],[-.153,.067,.035],[.173,.075,.053]];
export const curve=(x:number)=>.039*(x/.2)**2;
export const riverZ=(x:number)=>.108+.011*Math.sin(x*17+.4);
export const reach=.194;
export const halfWidth=(x:number)=>.02*Math.sqrt(Math.max(0,1-(x/reach)**6));
export const level=.009;

export function sculptHenan(px:number,pz:number,height:number,colors:number[]){
  const x=px-longmen.x,z=pz-longmen.z;
  if(Math.abs(x)>.225 || z<-.084 || z>.16)return height;
  const gap=Math.abs(z-riverZ(x))-halfWidth(x);
  const channel=Math.min(1,Math.max(0,(.006-gap)/.012),Math.max(0,(reach+.005-Math.abs(x))/.01));
  const cliff=Math.min(.225-Math.abs(x),z+.084-curve(x),.095+curve(x)-z);
  const bank=Math.min(reach+.022-Math.abs(x),.026-gap);
  const t=Math.max(0,Math.min(1,Math.max(cliff,bank)/.022));
  if(!t)return height;
  const blend=t*t*(3-2*t);
  const front=Math.max(0,z-curve(x)-.003);
  let shade=1-.59*Math.exp(-((front/.035)**2))-.28*channel;
  for(const [a,b] of trees)shade-=.37*Math.exp(-((x-a)**2+(z-b)**2)/.00028);
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=1+(shade-1)*blend;
  return height+(level+.003-.007*channel-height)*blend;
}

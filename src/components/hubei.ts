// The display-scale hill is slightly north of Wuhan to leave room for the river.
export const wuhan={x:.248,z:.032};
export const trees=[[-.102,.012,.043],[-.085,.032,.031],[.082,-.011,.05],[.11,.023,.035]];
export const houses=[[-.082,-.027],[.084,.032]];
export const reach=.128;
export const waterLevel=.002;
export function riverZ(x:number){
  return .084+.011*Math.sin(30*x+.55)-.045*x;
}
export function halfWidth(x:number){
  return .023*Math.sqrt(Math.max(0,1-(x/reach)**6));
}
function smooth(t:number){
  const a=Math.min(1,Math.max(0,t));
  return a*a*(3-2*a);
}

export function sculptHubei(px:number,pz:number,height:number,colors:number[]){
  const x=px-wuhan.x,z=pz-wuhan.z;
  if(Math.abs(x)>.145 || z<-.09 || z>.14)return height;
  const bank=Math.abs(z-riverZ(x))-halfWidth(x);
  const channel=smooth((.014-bank)/.016)*smooth((reach+.01-Math.abs(x))/.012);
  const slope=1-smooth((Math.hypot(x/.115,z/.071)-.44)/.56);
  if(!channel && !slope && Math.abs(x)>.13)return height;
  const hill=height+(.027-height)*slope;
  const bed=waterLevel-.005+.006*smooth((bank+.01)/.012);
  let shade=1-.54*Math.exp(-((x/.056)**4+(z/.055)**4))-.2*channel;
  for(const [a,b] of trees)shade-=.37*Math.exp(-((x-a)**2+(z-b)**2)/.00026);
  for(const [a,b] of houses)shade-=.49*Math.exp(-((x-a)**2+(z-b)**2)/.00045);
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=shade;
  return hill+(bed-hill)*channel;
}

// Display-scale valley near Hunyuan. Heights are relative to the stream bed.
export const hunyuan={x:.025,z:-.268,level:.041};
export const streamZ=(x:number)=>.084+.012*Math.sin(34*x+.4);
export const reach=.098;
export const streamWidth=(x:number)=>.011*Math.sqrt(Math.max(0,1-(x/reach)**6));
export const halls=[
  {x:-.059,y:.151,w:.076},
  {x:.055,y:.196,w:.068}
];
export const posts=halls.flatMap(({x,w,y})=>[-1,1].map(side=>({x:x+side*w*.32,y,z:.047})));

export function sculptShanxi(px:number,pz:number,height:number,colors:number[]){
  const x=px-hunyuan.x,z=pz-hunyuan.z;
  if(Math.abs(x)>.119||z<-.083||z>.119)return height;
  const gap=Math.abs(z-streamZ(x))-streamWidth(x);
  const edge=Math.max(Math.min(.117-Math.abs(x),z+.038,.083-z),
    Math.min(.111-Math.abs(x),.018-gap));
  const t=Math.min(1,Math.max(0,edge/.016));
  const channel=Math.max(0,Math.min(1,(.005-gap)/.009,(reach+.004-Math.abs(x))/.008));
  const d=Math.max(0,Math.abs(x)-.09);
  let shade=1-.55*Math.exp(-(d*d+(z+.018)**2)/.0012)-.25*channel;
  for(const foot of posts)shade-=.52*Math.exp(-((x-foot.x)**2+(z-foot.z)**2)/.000095);
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=shade;
  return height+(hunyuan.level-.005*channel-height)*t*t*(3-2*t);
}

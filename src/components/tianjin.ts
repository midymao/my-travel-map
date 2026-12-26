// Yongle Bridge in the centred relief grid. Local X follows the deck.
export const bridge = { x:-.0852, z:.1517, yaw:25*Math.PI/180 };
const c=Math.cos(bridge.yaw), s=Math.sin(bridge.yaw);

// Local x, z, width, depth, height. Leave both approaches open.
export const banks = [
  [-.099,-.068,.031,.035,.043],[-.06,-.102,.032,.026,.028],
  [-.085,.074,.036,.031,.025],[-.122,.095,.025,.035,.037],
  [.097,-.078,.034,.034,.046],[.139,-.09,.026,.028,.032],
  [.119,.067,.029,.026,.028],[.16,.056,.032,.035,.04]
] as const;

// Schematic course, widened at the bridge for the miniature.
const river = [
  [-.05,-.18],[-.022,-.15],[.004,-.119],[.009,-.09],
  [0,-.042],[0,.032],[.006,.06],[.028,.089],[.07,.11],
  [.099,.117],[.13,.14],[.148,.17],[.177,.204],[.24,.24]
];

export function sculptTianjin(px:number,pz:number,height:number,colors:number[]) {
  const dx=px-bridge.x,dz=pz-bridge.z;
  const x=dx*c-dz*s, z=dx*s+dz*c;
  if(z<-.21 || z>.27 || Math.abs(x)>.27)return height;
  let distance=Infinity;
  for(let i=1;i<river.length;i++){
    const [a,b]=river[i-1], [u,v]=river[i];
    if(z<b-.03 || z>v+.03)continue;
    const ex=u-a,ez=v-b;
    const t=Math.max(0,Math.min(1,((x-a)*ex+(z-b)*ez)/(ex*ex+ez*ez)));
    distance=Math.min(distance,Math.hypot(x-a-t*ex,z-b-t*ez));
  }
  const width=.011+.016*Math.exp(-z*z/.008);
  const water=Math.max(0,1-(distance/width)**2);
  let shade=1-.48*Math.exp(-((x/.101)**4+(z/.049)**4));
  for(const [cx,cz,w,d] of banks){
    const u=Math.max(0,Math.abs(x-cx)-w/2),v=Math.max(0,Math.abs(z-cz)-d/2);
    shade-=.44*Math.exp(-(u*u+v*v)/.00014);
  }
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=shade*(1-.63*water);
  return height-.006*water;
}

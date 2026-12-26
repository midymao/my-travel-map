// The Lhasa valley sits just south of this ridge. Leave room for the stairs.
export const marpoRi={x:.092,z:.097,y:.179};

export function sculptTibet(px:number,pz:number,height:number,colors:number[]){
  const x=px-marpoRi.x,z=pz-marpoRi.z;
  const radius=Math.hypot(x/.224,z/.106);
  if(radius>=1)return height;
  const t=Math.min(1,(1-radius)/.20),blend=t*t*(3-2*t);
  const rock=Math.hypot(x/.202,(z+.009+.008*Math.sin(32*x))/.079);
  const outcrop=.007*Math.sin(178*x+26*z)+.004*Math.cos(99*x-65*z);
  const ridge=Math.max(0,Math.min(1,(1-rock)*1.72));
  const relief=ridge*(.081+outcrop);
  const shadow=Math.exp(-((Math.max(0,rock-.73)/.31)**2));
  const light=(1-.45*shadow)*(.94+outcrop*6);
  const i=colors.length-3;
  colors[i]+=blend*(.26*light-colors[i]);
  colors[i+1]+=blend*(.326*light-colors[i+1]);
  colors[i+2]+=blend*(.377*light-colors[i+2]);
  return height+blend*(marpoRi.y+relief-height);
}

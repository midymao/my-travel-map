// Mount Tai in the centred Shandong relief grid.
export const taian={x:-.2126,z:.0638};

export function sculptShandong(px:number,pz:number,height:number,colors:number[]){
  const x=px-taian.x,z=pz-taian.z;
  const radius=Math.hypot(x/.143,z/.139);
  if(radius>=1)return height;
  const t=Math.min(1,(1-radius)/.32);
  const blend=t*t*(3-2*t);
  const shade=1-.53*blend;
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=shade;
  return height+(.007-height)*blend;
}

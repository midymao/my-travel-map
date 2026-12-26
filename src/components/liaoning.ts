// Display-scale precinct on the Shenyang plain, in the centred relief grid.
export const shenyang={x:.105,z:-.13};
export const hallZ=-.097;
export const courtLevel=.006;
export const pavilions=Array.from({length:5},(_,row)=>{
  const x=.061+.012*row,z=-.029+.048*row;
  return [{x:-x,z},{x,z}];
}).flat();

export function sculptLiaoning(px:number,pz:number,height:number,colors:number[]){
  const x=px-shenyang.x,z=pz-shenyang.z;
  if(Math.abs(x)>.17 || z<-.201 || z>.207)return height;
  // Match the taper of the open court and blend only the outer margin.
  const edge=Math.min(z+.201,.207-z,.11+.25*Math.max(0,z+.041)-Math.abs(x));
  if(edge<=0)return height;
  const t=Math.min(1,edge/.017), blend=t*t*(3-2*t);
  const radius=Math.max(0,Math.hypot(x,z-hallZ)-.066);
  let shade=1-.58*Math.exp(-((radius/.014)**2));
  for(const site of pavilions){
    const dx=Math.max(0,Math.abs(x-site.x)-.014),dz=Math.max(0,Math.abs(z-site.z)-.014);
    shade-=.51*Math.exp(-(dx*dx+dz*dz)/.000079);
  }
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=1+(shade-1)*blend;
  return height+(courtLevel-height)*blend;
}

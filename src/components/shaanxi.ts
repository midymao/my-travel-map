// Align the pit with the Guanzhong plain. All excavation stays inside its rim.
export const lintong={x:.054,z:.11,yaw:.59,w:.12,d:.066,floor:.022,depth:.016};
const c=Math.cos(lintong.yaw),s=Math.sin(lintong.yaw);

export function sculptShaanxi(px:number,pz:number,height:number,colors:number[]){
  const dx=px-lintong.x,dz=pz-lintong.z;
  const x=dx*c-dz*s,z=dx*s+dz*c;
  if(Math.abs(x)>lintong.w || Math.abs(z)>lintong.d)return height;
  for(let j=colors.length-3;j<colors.length;j++)colors[j]*=.58;
  return lintong.floor-.004;
}

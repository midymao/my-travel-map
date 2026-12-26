// Grid coordinates run east and south. Keep the two shores on separate levels
// from the harbour surface; only the existing land vertices are displaced.
export const peak={x:.108,z:.233,y:.162};
export const ifc={x:.058,z:.192};
export const bank={x:.154,z:.175};
export const clock={x:.144,z:.078};
export const blocks=[
  // x, z, width, depth, height, finish (rear ridge to waterfront)
  [.086,.211,.023,.020,.108,0],[.137,.202,.021,.018,.122,0],
  [.189,.198,.023,.024,.139,0],[.209,.175,.019,.024,.093,1],
  [.029,.184,.020,.017,.076,1],[.085,.181,.016,.020,.091,2],
  [.106,.174,.021,.017,.052,1],[.124,.169,.013,.018,.079,2],
  [.183,.161,.017,.019,.068,1],[.198,.154,.012,.019,.049,2]
];
export const kowloon=[[.100,.044,.028,.019,.027],[.124,.053,.015,.021,.035],
  [.171,.087,.022,.018,.023],[.193,.103,.016,.017,.034]];
const bases=[...blocks,...kowloon,[ifc.x,ifc.z,.032,.028],
  [bank.x,bank.z,.032,.030],[clock.x,clock.z,.016,.014]];

export function sculptHongKong(x:number,z:number,height:number,colors:number[]){
  if(x<0 || x>.255 || z<.015 || z>.31)return height;
  const i=colors.length-3;
  const u=(x-peak.x)/.112,v=(z-peak.z)/.066;
  const r=Math.hypot(u,v);
  if(r<1){
    const k=Math.min(1,(1-r)*1.8);
    const shoulder=.022*Math.sin(8*u+2*v)*Math.sin(5*v);
    height+=Math.max(0,1-r**1.22)*(peak.y-height+shoulder);
    colors[i]+=k*(.105-colors[i]);
    colors[i+1]+=k*(.173-colors[i+1]);
    colors[i+2]+=k*(.148-colors[i+2]);
  }
  let gap=1;
  for(const [a,b,w,d] of bases){
    gap=Math.min(gap,Math.hypot(Math.max(0,Math.abs(x-a)-w/2),Math.max(0,Math.abs(z-b)-d/2)));
  }
  const shade=1-.61*Math.exp(-((gap/.008)**2));
  for(let j=i;j<i+3;j++)colors[j]*=shade;
  const t=Math.max(0,Math.min(1,(.015-gap)/.011));
  return height+(.006-height)*t*t*(3-2*t);
}

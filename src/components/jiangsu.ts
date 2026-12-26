// Positions in the centred Jiangsu grid, shared by the miniature and terrain.
export const pavilion={x:.109,z:.235};
export const gate={x:.263,z:.2};
export const path=[[.108,.255],[.137,.306],[.195,.3],[.227,.266],[.293,.278]];
export const rocks=[
  [.068,.302,.022,.055], [.092,.322,.016,.032], [.319,.245,.018,.041]
];
export const pond={x:.19,z:.288,rx:.109,rz:.044};
export function shoreline(a:number) {
  return 1+.095*Math.sin(3*a+.8)+.065*Math.cos(5*a-.7)+.04*Math.sin(7*a);
}

export function sculptJiangsu(x:number,z:number,height:number,colors:number[]) {
  if(x<0||x>.37||z<.1||z>.36)return height;
  const dx=(x-pond.x)/pond.rx,dz=(z-pond.z)/pond.rz;
  const r=Math.hypot(dx,dz)/shoreline(Math.atan2(dz,dx));
  const bank=Math.min(1,Math.max(0,(1.13-r)/.19));
  const base=((x-pavilion.x)/.066)**2+((z-pavilion.z)/.062)**2;
  let shade=1-.59*Math.exp(-base*base);
  shade-=.38*Math.exp(-((x-.245)**2+(z-.165)**2)/.00035);
  const wall=Math.max(0,Math.abs(x-gate.x)-.072);
  shade-=.47*Math.exp(-(wall*wall+(z-gate.z)**2)/.00029);
  for(const [a,b,w] of rocks)shade-=.52*Math.exp(-((x-a)**2+(z-b)**2)/(w*w));
  for(const [a,b] of path)shade-=.23*Math.exp(-((x-a)**2+(z-b)**2)/.00035);
  for(let i=colors.length-3;i<colors.length;i++)colors[i]*=Math.max(.17,shade)*(1-.36*bank);
  return height*(1-bank)-.005*bank;
}

// Qinghai Hu, Natural Earth 1:50m lakes. Local X runs east, Z south.
// Enlarge around the projected centre so the bays survive at card scale.
export const basin={x:.286,z:-.099,y:.143};
export const shore=[
  [100.752734,36.810889],[100.745703,36.781104],[100.722656,36.74502],
  [100.722559,36.672803],[100.704297,36.589355],[100.627539,36.556836],
  [100.522949,36.580176],[100.430566,36.641064],[100.227734,36.644678],
  [99.958496,36.678711],[99.827441,36.739404],[99.700391,36.853125],
  [99.649902,36.911279],[99.680859,36.947412],[99.761621,36.948242],
  [99.816406,36.955371],[99.834473,36.988037],[99.804297,37.066602],
  [99.787207,37.149023],[99.836328,37.182471],[99.95625,37.217822],
  [100.104297,37.201562],[100.274512,37.150244],[100.447852,37.025195],
  [100.585547,36.902637]
].map(([lon,lat])=>[(lon-100.2)*.256,(36.89-lat)*.275]);

export const peaks=[[-.119,-.088,.042,.049],[-.066,-.115,.052,.069],
  [-.008,-.103,.046,.053],[.045,-.081,.037,.038]];
export const tents=[[.104,-.046,.023],[.143,-.026,.019]];
export const yaks=[[-.135,.052],[-.095,.073],[-.143,.097],[-.103,.122],[-.052,.103]];

// Bake soft foot shadows into the existing vertex colours.
const contacts=[
  ...peaks.map(([x,z,r])=>[x,z,r,r*.61]),
  ...tents.map(([x,z,r])=>[x,z,r,r]),
  ...yaks.map(([x,z])=>[x,z,.022,.012]),[.045,.140,.019,.015]
];
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function sculptQinghai(px:number,pz:number,height:number,colors:number[]){
  const x=px-basin.x,z=pz-basin.z;
  if(Math.abs(x)>.235 || Math.abs(z)>.202)return height;
  let inside=false,dist2=1;
  for(let i=0,j=shore.length-1;i<shore.length;j=i++){
    const [a,b]=shore[j],dx=shore[i][0]-a,dz=shore[i][1]-b;
    if((b>z)!==(shore[i][1]>z) && x<a+dx*(z-b)/dz)inside=!inside;
    const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz));
    dist2=Math.min(dist2,(x-a-t*dx)**2+(z-b-t*dz)**2);
  }
  const d=inside?0:Math.sqrt(dist2);
  const meadow=Math.min(.176-Math.abs(x),.163-z,z-.035);
  const farmland=Math.min(.199+x,-.115-x,.006-z,z+.082);
  let influence=Math.max(.038-d,meadow,farmland);
  let shadow=0;
  for(const [a,b,w,h] of contacts){
    const r=Math.hypot((x-a)/w,(z-b)/h);
    influence=Math.max(influence,(1-r)*h);
    shadow=Math.max(shadow,.65*Math.exp(-r*r));
  }
  const t=clamp(1+influence/.034),blend=t*t*(3-2*t);
  const bank=clamp((d-.005)/.013);
  const i=colors.length-3;
  const light=(1-shadow)*(.74+.26*bank);
  colors[i]+=blend*(.38*light-colors[i]);
  colors[i+1]+=blend*(.453*light-colors[i+1]);
  colors[i+2]+=blend*(.39*light-colors[i+2]);
  return height+blend*(basin.y-.010*(1-bank)-height);
}

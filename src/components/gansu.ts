// Local relief coordinates. The caravan follows the same crest as the terrain.
export const oasis={x:-.282,z:-.235,base:.119,radius:.099};
export const crest=(x:number)=>-.063-.012*Math.cos(31*x);
export const duneHeight=(x:number)=>.043+.009*Math.sin(46*x-.5);
export function shore(t:number,outer:boolean){
  return -.018+(1-t*t)*(outer ? .077 : .024);
}

export function sculptGansu(px:number,pz:number,height:number,colors:number[]){
  const x=px-oasis.x,z=pz-oasis.z;
  const distance=Math.hypot(x/.163,z/(z<0 ? .127 : .102));
  if(distance>=1)return height;
  const blend=Math.min(1,(1-distance)/.26);
  const weight=blend*blend*(3-2*blend);
  const back=z-crest(x);
  const flank=Math.abs(x+.018*Math.sin(46*z))-.124;
  const front=z-.081-.006*Math.sin(48*x);
  const sand=Math.max(0,
    duneHeight(x)*Math.max(0,1-Math.abs(back)/(back<0?.044:.052))**1.6,
    .033*Math.max(0,1-Math.abs(flank)/.048)**1.7,
    .014*Math.max(0,1-Math.abs(front)/.023)**1.6);
  const t=x/oasis.radius;
  const shoreGap=Math.max(0,Math.abs(x)-oasis.radius,shore(t,false)-z,z-shore(t,true));
  const rise=Math.min(1,shoreGap/.015);
  const y=oasis.base+rise*sand;
  const i=colors.length-3;
  const tone=.88+.12*rise+Math.min(.13,sand*3);
  colors[i]+=weight*(.84*tone-colors[i]);
  colors[i+1]+=weight*(.615*tone-colors[i+1]);
  colors[i+2]+=weight*(.36*tone-colors[i+2]);
  return height+weight*(y-height);
}

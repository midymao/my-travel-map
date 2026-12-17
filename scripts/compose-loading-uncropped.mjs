import sharp from 'sharp';
const out='C:/Users/user/.codex/visualizations/2026/12/11/01a2630a-de82-7e71-9863-65570e2799ae';
const photos=[];
for(let i=0;i<20;i++){
 let s=sharp(`${out}/collage-photo-${i}.jpg`);if(i===1)s=s.rotate(-90);
 const b=await s.toBuffer(),m=await sharp(b).metadata();photos.push({b,r:m.width/m.height});
}
const W=2560,target=1440,gap=3;let best,score=Infinity;
// Search complete-frame rows; no photograph is cropped to satisfy a fixed slot.
for(let k=0;k<40000;k++){
 const ids=Array.from({length:20},(_,i)=>i);
 for(let j=19;j>0;j--){const p=Math.floor(Math.random()*(j+1));[ids[j],ids[p]]=[ids[p],ids[j]];}
 const rows=[ids.slice(0,5),ids.slice(5,12),ids.slice(12)];
 const hs=rows.map(r=>(W-gap*(r.length-1))/r.reduce((a,i)=>a+photos[i].r,0));
 const total=hs.reduce((a,h)=>a+h,0)+gap*2;
 const cost=Math.abs(total-target)+Math.max(0,Math.max(...hs)-720)*.2;
 if(cost<score){score=cost;best={rows,hs,total};}
}
const H=Math.round(best.total),parts=[];let y=0;
for(const [ri,row] of best.rows.entries()){
 const h=Math.round(best.hs[ri]);let x=0;
 for(const i of row){const p=photos[i],w=Math.round(h*p.r);
 const stats=await sharp(p.b).stats(),mean=stats.channels.slice(0,3).reduce((a,c)=>a+c.mean,0)/3;
 const input=await sharp(p.b).resize(w,h,{fit:'fill'}).modulate({saturation:.62,brightness:Math.max(.85,Math.min(1.2,118/mean))}).linear(.9,9).jpeg({quality:94}).toBuffer();
 parts.push({input,left:x,top:y});x+=w+gap;}
 y+=h+gap;
}
const actualH=y-gap;
const mask=Buffer.from(`<svg width="${W}" height="${actualH}"><defs><radialGradient id="v"><stop stop-color="#191511" stop-opacity=".72"/><stop offset=".55" stop-color="#191511" stop-opacity=".40"/><stop offset="1" stop-color="#151310" stop-opacity=".52"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
await sharp({create:{width:W+8,height:actualH,channels:3,background:'#211e1a'}}).composite([...parts,{input:mask,left:0,top:0}]).jpeg({quality:93}).toFile(`${out}/loading-collage-desktop-uncropped.jpg`);
console.log(JSON.stringify(best));

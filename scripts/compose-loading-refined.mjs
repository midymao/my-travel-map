import sharp from 'sharp';
const out='C:/Users/user/.codex/visualizations/2026/12/11/01a2630a-de82-7e71-9863-65570e2799ae';
const rows=[[4,0,2,5,17],[9,6,19,13,7],[10,3,8,15,12],[14,11,16,1,18]];
const W=2560,H=1440,gap=3,parts=[];
for(const [rowIndex,row] of rows.entries()){
 const photos=[];
 for(const i of row){let s=sharp(`${out}/collage-photo-${i}.jpg`);if(i===1)s=s.rotate(-90);const b=await s.toBuffer();const m=await sharp(b).metadata();photos.push({b,r:m.width/m.height});}
 const sum=photos.reduce((a,p)=>a+p.r,0);let x=0;
 const top=Math.round(rowIndex*H/4),h=Math.round((rowIndex+1)*H/4)-top-(rowIndex===3?0:gap);
 for(let j=0;j<photos.length;j++){
  const p=photos[j],w=j===photos.length-1?W-x:Math.round((W-gap*4)*p.r/sum);
  const stats=await sharp(p.b).stats();
  const mean=stats.channels.slice(0,3).reduce((a,c)=>a+c.mean,0)/3;
  const exposure=Math.max(.8,Math.min(1.24,118/mean));
  const input=await sharp(p.b).resize(w,h,{fit:'cover',position:'north'}).modulate({saturation:.58,brightness:exposure}).linear(.88,12).recomb([[1.025,.012,0],[.004,1,0],[0,0,.96]]).jpeg({quality:95}).toBuffer();
  parts.push({input,left:x,top});x+=w+gap;
 }
}
const mask=Buffer.from(`<svg width="${W}" height="${H}"><defs><radialGradient id="v" rx=".65" ry=".65"><stop offset="0" stop-color="#171410" stop-opacity=".78"/><stop offset=".34" stop-color="#171410" stop-opacity=".65"/><stop offset=".75" stop-color="#171410" stop-opacity=".35"/><stop offset="1" stop-color="#100f0e" stop-opacity=".51"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
const base=await sharp({create:{width:W,height:H,channels:3,background:'#211e1a'}}).composite([...parts,{input:mask,left:0,top:0}]).jpeg({quality:94}).toBuffer();
await sharp(base).jpeg({quality:93}).toFile(`${out}/loading-collage-desktop-refined.jpg`);
await sharp(base).webp({quality:85}).toFile(`${out}/loading-collage-desktop-refined.webp`);

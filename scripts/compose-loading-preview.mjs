import sharp from 'sharp';
const out='C:/Users/user/.codex/visualizations/2026/12/11/01a2630a-de82-7e71-9863-65570e2799ae';
// Interleave close portraits and group memories; preserve every source photograph.
const rows=[[0,4,5,6,2,17,8],[7,9,3,12,10,14],[11,13,15,16,18,19,1]];
const W=2560,gap=3,parts=[];let y=0;
for(const row of rows){
 const photos=[];
 for(const i of row){let s=sharp(`${out}/collage-photo-${i}.jpg`);if(i===1)s=s.rotate(-90);const b=await s.toBuffer();const m=await sharp(b).metadata();photos.push({b,r:m.width/m.height});}
 const h=Math.round((W-gap*4)/photos.reduce((a,p)=>a+p.r,0));let x=0;
 for(let j=0;j<photos.length;j++){const p=photos[j];const w=j===photos.length-1?W-x:Math.round(h*p.r);const input=await sharp(p.b).resize(w,h,{fit:'cover',position:'attention'}).modulate({saturation:.65,brightness:.85}).jpeg().toBuffer();parts.push({input,left:x,top:y});x+=w+gap;}
 y+=h+gap;
}
const H=y-gap;
const mask=Buffer.from(`<svg width="${W}" height="${H}"><defs><radialGradient id="v"><stop offset="0" stop-color="#171310" stop-opacity=".68"/><stop offset=".5" stop-color="#171310" stop-opacity=".32"/><stop offset="1" stop-color="#100e0c" stop-opacity=".58"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
await sharp({create:{width:W,height:H,channels:3,background:'#201c18'}}).composite([...parts,{input:mask,left:0,top:0}]).jpeg({quality:92}).toFile(`${out}/loading-collage-desktop-preview.jpg`);
console.log(`${W} x ${H}`);

import fs from 'node:fs/promises';
import sharp from 'sharp';
import decode from 'heic-decode';
const root='.local-assets/images/loading-collage';
const out='C:/Users/user/.codex/visualizations/2026/12/11/01a2630a-de82-7e71-9863-65570e2799ae';
const files=(await fs.readdir(root)).filter(n=>/\.(jpe?g|heic)$/i.test(n)).sort();
const images=[];
for(const [i,name] of files.entries()){
 let input=await fs.readFile(`${root}/${name}`), opts;
 if(/heic$/i.test(name)){const d=await decode({buffer:input});input=Buffer.from(d.data);opts={raw:{width:d.width,height:d.height,channels:4}};}
 const b=await sharp(input,opts).rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer();
 const m=await sharp(b).metadata();images.push({b,name,w:m.width,h:m.height});
 const thumb=await sharp(b).resize(300,220,{fit:'contain',background:'#222'}).jpeg().toBuffer();
 images[i].thumb=thumb;
}
await fs.writeFile(`${out}/collage-manifest.json`,JSON.stringify(images.map(({name,w,h},i)=>({i,name,w,h})),null,2));
await sharp({create:{width:1500,height:220*Math.ceil(images.length/5),channels:3,background:'#222'}}).composite(images.map((x,i)=>({input:x.thumb,left:(i%5)*300,top:Math.floor(i/5)*220}))).jpeg().toFile(`${out}/collage-contact.jpg`);
for(let i=0;i<images.length;i++)await fs.writeFile(`${out}/collage-photo-${i}.jpg`,images[i].b);

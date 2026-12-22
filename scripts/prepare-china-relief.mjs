// node scripts/prepare-china-relief.mjs .astro/china-source.json
// https://geojson.cn/api/tiandi/0.3.0/100000.topo.json · Copyright (c) 2025 GeoJSON.CN
import { readFile, writeFile } from "node:fs/promises";
import { feature } from "topojson-client";
import { geoConicEqualArea } from "d3-geo";
const src = JSON.parse(await readFile(process.argv[2],"utf8"));
const visited = JSON.parse(await readFile("public/data/china-provinces.geo.json","utf8")).features;
const projection = geoConicEqualArea().rotate([-105,0]).center([0,36]).parallels([25,47]).scale(1190).translate([540,350]);
const project = coord => {
  const [x,y] = projection(coord);
  return [x,y*.8];
};
// Reduce shared arcs just once, in projected pixels.
function simplify(points) {
  if (points.length < 4) return points;
  const [x,y]=points[0], dx=points.at(-1)[0]-x, dy=points.at(-1)[1]-y;
  let d=.75, split=0;
  points.forEach(([a,b],i)=>{
    const t=Math.max(0,Math.min(1,((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy||1)));
    const dist=Math.hypot(a-x-dx*t,b-y-dy*t);
    if(dist>d){d=dist;split=i}
  });
  if(!split) return points.length>2 && !dx && !dy ? points : [points[0],points.at(-1)];
  return simplify(points.slice(0,split+1)).slice(0,-1).concat(simplify(points.slice(split)));
}
const arcs=src.arcs.map(arc=>{
  let x=0,y=0;
  return simplify(arc.map(([a,b])=>project(src.transform?[(x+=a)*src.transform.scale[0]+src.transform.translate[0],(y+=b)*src.transform.scale[1]+src.transform.translate[1]]:[a,b])));
});
const data=feature({type:'Topology',arcs},src.objects.default).features;
const round=n=>Math.round(n*10)/10;
const path=pts=>"M"+pts.map(p=>p.map(round).join(',')).join(' ');
const bounds=pts=>{
  const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y)].map(round);
};
const regions=data.filter(f=>f.properties.code).map(f=>{
  const {name,code}=f.properties;
  const rings=f.geometry.coordinates.flat();
  return {code,name,d:rings.map(r=>path(r.slice(0,-1))+"Z").join(''),box:bounds(rings.flat())};
});
const lines=data.filter(f=>!f.properties.code).flatMap(f=>f.geometry.coordinates.map(path)).join('');
const box=bounds(data.flatMap(f=>f.geometry.coordinates.flat(f.properties.code?2:1)));
const lit=visited.map(f=>f.properties.code);
if(regions.length!==34 || !lit.every(c=>regions.some(r=>r.code===c))) throw Error("Missing region");
console.log(box,regions.map(r=>[r.name,r.box]));
await writeFile('public/data/china-relief.json',JSON.stringify({source:src.meta,box,regions,lines,lit})+'\n');

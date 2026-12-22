// node scripts/prepare-atlas-context.mjs .astro/ne-places.json
// https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places_simple.geojson
import {readFileSync,writeFileSync} from "node:fs";
import {geoConicEqualArea,geoPath} from "d3-geo";
import {mesh} from "topojson-client";
const world=JSON.parse(readFileSync("public/data/countries-50m.json"));
const cities=JSON.parse(readFileSync(process.argv[2])).features;
const projection=geoConicEqualArea().rotate([-105,0]).center([0,36]).parallels([25,47])
  .scale(1190).translate([540,350]).clipExtent([[-100,-200],[1400,975]]);
const path=geoPath(projection).digits(1);
const outside=g=>!["156","344","446","158"].includes(g.id);
const lines=mesh(world,world.objects.countries,(a,b)=>outside(a)&&outside(b));
// Label offsets keep the neighbouring capitals clear of the raised province edges.
const labels=[
  ["Irkutsk",7,-6],["Chita",7,-5],["Ulaanbaatar",7,4],["Kyzyl",7,4],
  ["Almaty",-6,-8],["New Delhi",0,22],["Kathmandu",-6,16],["Thimphu",-5,24],
  ["Kolkata",-7,5],["Dhaka",7,4],["Mandalay",-7,4],["Yangon",-7,5],
  ["Chiang Mai",7,-6],["Vientiane",7,5],["Hanoi",-6,13],["Da Nang",7,4],
  ["Seoul",-6,5],["Busan",-7,12],["Manila",-6,-7]
].map(([name,dx,dy])=>{
  const city=cities.find(f=>f.properties.name===name);
  const [x,y]=projection(city.geometry.coordinates);
  if(x<0||x>1250||y<0||y>850)throw Error(name);
  return `<g transform="translate(${x.toFixed(1)} ${(y*.8).toFixed(1)}) rotate(-5)"><circle r="1.9"/><text x="${dx}" y="${dy}" text-anchor="${dx<0?"end":"start"}">${name}</text></g>`;
});
writeFileSync("public/data/atlas-context.svg",`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -160 1500 940" preserveAspectRatio="none">
<!-- Natural Earth 1:50m via world-atlas and Natural Earth populated places -->
<defs>
  <linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="840" x2="980"><stop stop-color="white"/><stop offset=".77" stop-color="white" stop-opacity=".12"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <mask id="edge"><rect x="-100" y="-160" width="1500" height="940" fill="url(#fade)"/></mask>
</defs>
<g mask="url(#edge)">
<path fill="none" stroke="#9bb2c3" stroke-width="1.05" opacity=".62" transform="scale(1 .8)" d="${path(lines)}"/>
<g fill="#c1cfda" font-family="Georgia,serif" font-size="12.5" letter-spacing=".6" stroke="#101419" stroke-width="2.2" paint-order="stroke">
${labels.join("\n")}
</g></g></svg>\n`);

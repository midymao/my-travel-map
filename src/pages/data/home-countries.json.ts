import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { numericByAlpha2 } from "../../data/countries.ts";

// Keep original quantized arcs (including shared/reversed borders), but ship
// only countries that can be selected on the globe.
export async function GET() {
  const source=JSON.parse(await readFile("public/data/countries-50m.json","utf8"));
  const wanted=new Set(Object.values(numericByAlpha2));
  const indices=new Map<number,number>();
  const arcs:number[][][]=[];
  function remap(value:number | unknown[]):unknown {
    if(Array.isArray(value))return value.map(part=>remap(part as number | unknown[]));
    const id=value<0?~value:value;
    if(!indices.has(id)){
      indices.set(id,arcs.length);
      arcs.push(source.arcs[id]);
    }
    const index=indices.get(id)!;
    return value<0?~index:index;
  }
  const geometries=source.objects.countries.geometries
    .filter((shape:{id:string})=>wanted.has(Number(shape.id)))
    .map((shape:{arcs:unknown[]})=>({...shape,arcs:remap(shape.arcs)}));
  const topology = {type:"Topology",transform:source.transform,
    objects:{countries:{type:"GeometryCollection",geometries}},arcs};
  const fills = execFileSync(process.execPath, ["scripts/prepare-globe-fills.mjs"], {
    input: JSON.stringify(topology), encoding: "utf8",
  });
  return Response.json({ ...topology, fills: JSON.parse(fills) });
}

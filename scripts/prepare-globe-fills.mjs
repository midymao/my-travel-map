// Run in a separate Node process because this browser library reads window.THREE
// at import time. Keep the Astro server's globals untouched.
import { feature } from 'topojson-client';

globalThis.window = {};
const { default: ConicPolygonGeometry } = await import('three-conic-polygon-geometry');
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const topology = JSON.parse(Buffer.concat(chunks).toString());
const countries = feature(topology, topology.objects.countries).features;
const fills = [];

function encode(array) {
  return Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString('base64');
}

// Only very large outlines need precomputation. Preserve the exact Float32
// vertices and triangle order used for rendering and pointer picking.
for (const [country, { geometry }] of countries.entries()) {
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) continue;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const [part, rings] of polygons.entries()) {
    if (rings[0].length < 3000) continue;
    const mesh = new ConicPolygonGeometry(rings, 0, 100.4, false, true, false, 5);
    const indices = mesh.index.array;
    fills.push({
      country, part, positions: encode(mesh.attributes.position.array),
      indices: encode(indices), indexBytes: indices.BYTES_PER_ELEMENT,
    });
  }
}
process.stdout.write(JSON.stringify(fills));

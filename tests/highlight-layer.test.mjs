import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { PerspectiveCamera, Raycaster, Vector3 } from 'three';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString('base64')}`;
const helperUrl = moduleUrl(await readFile(new URL('../src/components/globeHighlights.ts', import.meta.url), 'utf8'));
const { uniqueBoundarySegments } = await import(helperUrl);
const layerSource = (await readFile(new URL('../src/components/HighlightLayer.ts', import.meta.url), 'utf8'))
  .replaceAll("from './globeHighlights'", `from '${helperUrl}'`)
  .replace(/from '(three(?:\/[^']+)?|three-conic-polygon-geometry)'/g, (_, name) => `from '${import.meta.resolve(name)}'`);
// The browser geometry package checks window.THREE when it is first imported.
globalThis.window = {};
const { HighlightLayer } = await import(moduleUrl(layerSource)).finally(() => { delete globalThis.window; });

const countries = new Map([[1, { code: 'AA' }], [2, { code: 'BB' }]]);
const square = (id, left, right) => ({ id, geometry: { type: 'Polygon', coordinates: [
  [[left, 0], [left, 1], [right, 1], [right, 0], [left, 0]],
] } });

test('shared boundaries render once, including reversed edges and dateline aliases', () => {
  const segments = uniqueBoundarySegments([square(1, 0, 1), square(2, 1, 2)], countries);
  assert.equal(segments.length, 7);
  assert.equal(segments.filter(s => s.owners.size === 2).length, 1);
  assert.equal(uniqueBoundarySegments([square(1, 179, 180), square(2, -180, -179)], countries).length, 7);
});

test('zoom and selection reuse geometry and preserve surface detail', () => {
  const features = [square(1, 0, 1), square(2, 1, 2)];
  const layer = new HighlightLayer(features, countries, true);
  const geometry = layer.geometry;
  const positions = geometry.attributes.instanceStart.data.array;
  const fill = layer.children.find(child => child.material?.uniforms?.detail);
  assert.ok(fill);
  assert.equal(layer.children.length, 3, 'one fill, one casing and one core for all visited regions');
  const first = layer.pickerFor(features[0]);
  const second = layer.pickerFor(features[1]);
  assert.notEqual(first, second);
  assert.equal(first.material.visible, false);
  const lng = 0.5 * Math.PI / 180, lat = 0.5 * Math.PI / 180;
  const direction = new Vector3(Math.sin(lng) * Math.cos(lat), Math.sin(lat), Math.cos(lng) * Math.cos(lat));
  const ray = new Raycaster(direction.clone().multiplyScalar(300), direction.clone().negate());
  assert.ok(ray.intersectObject(first).length, 'non-rendering picker still has a ray intersection');
  assert.equal(ray.intersectObject(second).length, 0);
  layer.setSelection('AA');
  const a = first.geometry.getAttribute('highlightRegion').getX(0);
  const b = second.geometry.getAttribute('highlightRegion').getX(0);
  const weights = fill.material.uniforms.regionState.value;
  assert.equal(weights[a * 2 + 1], 1);
  assert.equal(weights[b * 2 + 1], 0);
  layer.setHover('BB');
  assert.equal(weights[b * 2], 1);
  assert.equal(fill.material.uniforms.liftScale.value, 0, 'reduced motion keeps the hover colour without lift');
  const edges = geometry.getAttribute('edgeRegions');
  assert.ok(Array.from({length: edges.count}, (_, i) => [edges.getX(i), edges.getY(i)])
    .some(pair => pair.includes(a) && pair.includes(b)), 'either neighbour can highlight the shared edge');
  layer.setZoom(0.25);
  const closeWidth = layer.materials[1].linewidth;
  layer.setZoom(2.4);
  assert.ok(layer.materials[1].linewidth < closeWidth);
  assert.equal(layer.geometry, geometry);
  assert.equal(geometry.attributes.instanceStart.data.array, positions);
  assert.ok(layer.children.includes(fill));
  assert.equal(fill.material.depthWrite, false);
  for (const material of layer.materials) {
    assert.equal(material.uniforms.regionState.value, weights);
    assert.equal(material.depthTest, true, 'far-side borders stay behind the opaque globe');
    assert.equal(material.depthWrite, false);
  }
  layer.setSelection(null);
  assert.equal(weights[a * 2 + 1], 0);
  assert.equal(weights[b * 2], 1, 'clearing selection preserves hover');
  let disposed = false;
  geometry.addEventListener('dispose', () => { disposed = true; });
  layer.dispose();
  assert.ok(disposed);
});

test('border batches return with their original triangles after crossing the horizon', () => {
  const layer = new HighlightLayer([square(1, 0, 1)], countries, true);
  const camera = new PerspectiveCamera(50, 1, 1, 1000);
  const geometry = layer.geometry;
  const triangles = geometry.index.array.slice();
  function view(z) {
    camera.position.set(0, 0, z);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    layer.updateBorders(camera, 800);
  }
  view(-300);
  assert.equal(geometry.drawRange.count, 0);
  view(300);
  assert.equal(geometry.drawRange.count, triangles.length);
  assert.deepEqual(geometry.index.array, triangles);
  const version = geometry.index.version;
  view(301);
  assert.equal(geometry.index.version, version, 'stable visibility avoids a new upload');
  layer.dispose();
});

test('switching hover mid-transition fades from the displayed state and stops when settled', t => {
  let frame = 0;
  const pending = new Map();
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  globalThis.requestAnimationFrame = cb => { pending.set(++frame, cb); return frame; };
  globalThis.cancelAnimationFrame = id => pending.delete(id);
  const advance = now => {
    assert.equal(pending.size, 1);
    const [[id, cb]] = pending;
    pending.delete(id);
    cb(now);
  };
  const layer = new HighlightLayer([square(1, 0, 1), square(2, 1, 2)], countries);
  const weights = layer.materials[0].uniforms.regionState.value;
  layer.setHover('AA');
  advance(performance.now() + 90);
  const halfway = weights[2];
  assert.ok(halfway > 0 && halfway < 1);
  layer.setHover('BB');
  assert.equal(weights[2], halfway);
  advance(performance.now() + 100);
  assert.ok(weights[2] < halfway && weights[2] > 0);
  assert.ok(weights[4] > 0 && weights[4] < 1);
  advance(performance.now() + 250);
  assert.equal(weights[2], 0);
  assert.equal(weights[4], 1);
  assert.equal(pending.size, 0);
  layer.dispose();
});

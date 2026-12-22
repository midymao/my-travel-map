import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const load = async path => JSON.parse(await readFile(new URL('../public/data/' + path, import.meta.url),'utf8'));
const atlas = await load('china-relief.json');

test('each lit province has relief shading and a bounded terrain mesh grid', async () => {
  for (const code of atlas.lit) {
    const read = ext => readFile(new URL('../public/data/relief/'+code+'.'+ext,import.meta.url));
    const [grid,image] = await Promise.all([read('bin'),read('webp')]);
    const width=grid[0],height=grid[1],peak=grid.readUInt16LE(2);
    assert.equal(Math.max(width,height),180,code);
    assert.equal(grid.length,4+width*height,code);
    assert.ok(peak>0 && peak<9000,code);
    const cells=grid.subarray(4);
    assert.ok(cells.includes(0) && cells.some(v=>v>100),code);
    assert.equal(image.toString('ascii',8,12),'WEBP',code);
    if(code==='540000')assert.ok(peak>7000);
    if(code==='310000')assert.ok(peak<200);
  }
});

test('relief uses the same 18 visited districts as the globe', async () => {
  const globe=await load('china-provinces.geo.json');
  assert.deepEqual(atlas.lit,globe.features.map(f=>f.properties.code));
  assert.ok(atlas.lit.every(code=>atlas.regions.some(r=>r.code===code)));
});

test('desktop relief includes all 34 regional silhouettes with finite, closed paths', () => {
  assert.equal(atlas.regions.length,34);
  assert.equal(new Set(atlas.regions.map(r=>r.code)).size,34);
  for(const {code,d,box} of atlas.regions){
    assert.match(code,/^\d{6}$/);
    assert.ok(box.every(Number.isFinite) && box[2]>0 && box[3]>0);
    assert.match(d,/^(M[-\d., ]+Z)+$/);
  }
});

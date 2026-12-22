import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { feature } from 'topojson-client';
import { GET } from '../src/pages/data/home-countries.json.ts';
import { numericByAlpha2 } from '../src/data/countries.ts';

test('homepage preserves all selectable polygon coordinates including islands with shared country IDs', async () => {
  const original=JSON.parse(await readFile('public/data/countries-50m.json','utf8'));
  const home=await (await GET()).json();
  const wanted=new Set(Object.values(numericByAlpha2));
  const extract=t=>feature(t,t.objects.countries).features;
  const expected=extract(original).filter(f=>wanted.has(Number(f.id)));
  const actual=extract(home);
  assert.equal(actual.length,expected.length);
  actual.forEach((f,i)=>assert.ok(JSON.stringify(f)===JSON.stringify(expected[i]),f.properties.name));
  assert.ok(home.arcs.length<original.arcs.length);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoverLoader } from '../src/components/postcard-album.mjs';
import { postcards } from '../src/data/postcards.mjs';
import { readFile } from 'node:fs/promises';

test('postcard requests promote an adjacent preload and reuse the same decode', async t => {
  const created = [];
  globalThis.Image = class {
    constructor() { created.push(this); }
    decode() { return Promise.resolve(); }
  };
  t.after(() => { delete globalThis.Image; });
  const load = createCoverLoader(2);
  const [first, second, third] = postcards;
  const pending = load(first, 'low');
  assert.equal(load(first), pending);
  assert.equal((await pending).fetchPriority, 'high');
  assert.equal(created.length, 1);
  await load(second);
  await load(first);
  await load(third);
  assert.equal(load(first), pending);
  await load(second);
  assert.equal(created.length, 4);
});

test('one bad postcard can be retried without discarding the displayed card', async t => {
  const [first, second] = postcards;
  let fail = true;
  globalThis.Image = class {
    async decode() {
      if (fail && this.src === second.fullImage) throw Error('bad image');
    }
  };
  t.after(() => { delete globalThis.Image; });
  const load = createCoverLoader();
  const original = await load(first);
  await assert.rejects(load(second), /bad image/);
  fail = false;
  assert.equal((await load(second)).src, second.fullImage);
  assert.equal(await load(first), original);
});

test('each postcard has an independent full-resolution WebP', async () => {
  for (const card of postcards) {
    const bytes = await readFile(new URL('../public' + card.fullImage, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', card.id);
  }
});

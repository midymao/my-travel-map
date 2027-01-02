import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { placeImages } from '../src/data/placeImages.ts';

test('every city has an original and both display sizes', async () => {
  for (const { src } of Object.values(placeImages)) {
    const original = decodeURIComponent(src);
    await access('public' + original);
    for (const size of ['_mobile', '_cards']) {
      const variant = original.replace('/places/', '/places/' + size + '/').replace(/\.[^./]+$/, '.webp');
      await access('public' + variant);
    }
  }
});

test('a failed city photo falls back to its own original and never exposes a broken image', async t => {
  const calls = [];
  const source = placeImages.sydney.src;
  let failOriginal = false;
  globalThis.window = globalThis;
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.Image = class {
    async decode() {
      calls.push(this.src.split('?')[0]);
      if (this.src.includes('.webp') || failOriginal) throw new Error('decode failed');
    }
    removeAttribute(key) { delete this[key]; }
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.matchMedia;
    delete globalThis.Image;
  });
  const { loadPhoto } = await import('../src/components/cityPhotos.ts');
  const fallback = loadPhoto(source, true);
  await fallback.done;
  assert.deepEqual(calls, ['/images/places/_mobile/Sydney.webp', source]);
  assert.equal(fallback.ready, true);
  failOriginal = true;
  const failed = loadPhoto(source, true);
  await failed.done;
  assert.equal(failed.ready, false);
  assert.equal(failed.image.src, undefined);
});

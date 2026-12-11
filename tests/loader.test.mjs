import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForRendering } from '../styles/loader.mjs';

const state = () => ({ signal: new AbortController().signal, pending: new Set(), revision: 0 });

test('keeps the mask while async effects initialize, then waits for GPU completion', async () => {
  const loading = state();
  loading.pending.add('vfx');
  let frames = 0, gpuFinished = false;
  const ready = await waitForRendering(loading, async () => {
    if (++frames === 5) { loading.pending.clear(); loading.revision++; }
  }, async () => {
    assert.ok(frames >= 7);
    assert.equal(loading.pending.size, 0);
    gpuFinished = true;
  });
  assert.equal(ready, true);
  assert.equal(gpuFinished, true);
});

test('a font/resize recapture during GPU wait must settle before revealing', async () => {
  const loading = state();
  let frames = 0, flushes = 0;
  const ready = await waitForRendering(loading, async () => {
    if (++frames === 4) { loading.pending.clear(); loading.revision++; }
  }, async () => {
    if (++flushes === 1) { loading.pending.add('title'); loading.revision++; }
  });
  assert.equal(ready, true);
  assert.equal(flushes, 2);
  assert.ok(frames >= 7);
});

test('destroying the deck during preparation never reveals a stale deck', async () => {
  const controller = new AbortController();
  const loading = { ...state(), signal: controller.signal };
  const ready = await waitForRendering(loading, async () => {}, async () => controller.abort());
  assert.equal(ready, false);
});

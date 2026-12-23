import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { TRUSTED_FILES, fetchTrusted } from '../src/input/trustedFiles';

const PAGE = 'https://game.test/assets/worker.js';
const serve = (path: string) => vi.fn<typeof fetch>(async () => new Response(readFileSync(`public${path}`)));

describe('fetchTrusted', () => {
  it.each([...TRUSTED_FILES.keys()])('accepts the shipped %s', async (path) => {
    const response = await fetchTrusted(path, PAGE, serve(path));
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(1000);
  });

  it('refuses a changed file', async () => {
    const load = vi.fn<typeof fetch>(async () => new Response('alert(1)'));
    await expect(fetchTrusted('/wasm/vision_wasm_internal.js', PAGE, load)).rejects.toThrow('was changed');
  });

  it.each([
    'https://evil.test/wasm/vision_wasm_internal.js', '//evil.test/models/hand_landmarker.task',
    '/other.js', '/wasm/vision_wasm_internal.js?data=secret', 'data:text/javascript,1', 'blob:https://game.test/1',
  ])('never contacts %s', async (address) => {
    const load = vi.fn<typeof fetch>();
    await expect(fetchTrusted(address, PAGE, load)).rejects.toThrow('Blocked');
    expect(load).not.toHaveBeenCalled();
  });
});

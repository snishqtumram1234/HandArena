/**
 * The only files the hand tracking worker may load, with their SHA-256 fingerprints.
 * One of them is run as code, so a changed file must never be accepted.
 * After updating MediaPipe, replace the files in `public/` and these values together.
 */
export const TRUSTED_FILES: ReadonlyMap<string, string> = new Map([
  ['/wasm/vision_wasm_internal.js', '67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4'],
  ['/wasm/vision_wasm_internal.wasm', '19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122'],
  ['/models/hand_landmarker.task', 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'],
]);

/** Loads a trusted file of this site. Anything else is refused before a request is made. */
export async function fetchTrusted(address: string, pageUrl: string, load: typeof fetch): Promise<Response> {
  const url = new URL(address, pageUrl);
  const expected = url.origin === new URL(pageUrl).origin && !url.search ? TRUSTED_FILES.get(url.pathname) : undefined;
  if (!expected) throw new TypeError(`Blocked request to ${url.origin}${url.pathname}`);
  const response = await load(url.href, { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`Could not load ${url.pathname}`);
  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const actual = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  if (actual !== expected) throw new Error(`${url.pathname} was changed, so it was not used`);
  const type = url.pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
  return new Response(bytes, { headers: { 'Content-Type': type } });
}

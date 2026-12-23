/** The one Node function the tests use, so no type package is needed. */
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array<ArrayBuffer>;
}

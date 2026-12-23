import { defineConfig } from 'vite';
import type { Connect, Plugin } from 'vite';

const PAGE_POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "connect-src 'self'",
  "worker-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
];
// The worker compiles WebAssembly and runs MediaPipe's loader, whose fingerprint is checked first.
const WORKER_POLICY = ["default-src 'none'", "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'", "connect-src 'self'"];

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), display-capture=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=()',
};

/** Sends strict headers with every file. */
const secure: Connect.NextHandleFunction = (request, response, next) => {
  for (const [name, value] of Object.entries(HEADERS)) response.setHeader(name, value);
  const path = (request.url ?? '').split('?')[0];
  const policy = /\/handWorker[^/]*$/.test(path) ? WORKER_POLICY : PAGE_POLICY;
  response.setHeader('Content-Security-Policy', policy.join('; '));
  next();
};

const securityHeaders: Plugin = {
  name: 'security-headers',
  configureServer: (server) => void server.middlewares.use(secure),
  configurePreviewServer: (server) => void server.middlewares.use(secure),
};

export default defineConfig({
  plugins: [securityHeaders],
  // Only this computer can open the game.
  server: { host: 'localhost' },
  preview: { host: 'localhost' },
  // Small files stay separate files, because the page's policy refuses inline ones.
  build: { assetsInlineLimit: 0 },
});

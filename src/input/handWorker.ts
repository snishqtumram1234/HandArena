import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { CAMERA, TRACKER } from '../config';
import type { Detection } from './handIdentity';
import { fetchTrusted } from './trustedFiles';

export type WorkerRequest = { frame: ImageBitmap; at: number };
export type WorkerReply =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'hands'; hands: Detection[]; at: number; costMs: number }
  | { type: 'error'; message: string };

const scope = self as unknown as {
  fetch: typeof fetch;
  import?: (url: string) => Promise<void>;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(reply: WorkerReply): void;
};

// A page's Content-Security-Policy may not cover its workers. This worker sees the
// camera, so it can load its own three files and has no other way to reach a network.
const realFetch = self.fetch.bind(self);
scope.fetch = (input) => fetchTrusted(input instanceof Request ? input.url : String(input), self.location.href, realFetch);
for (const name of ['XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'BroadcastChannel', 'Worker', 'indexedDB', 'caches']) {
  Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false });
}

// MediaPipe calls this hook to load its classic loader script, as importScripts is missing in module workers.
scope.import = async (url) => {
  const response = await scope.fetch(url);
  (0, eval)(await response.text());
};

async function load(delegate: 'GPU' | 'CPU'): Promise<HandLandmarker> {
  const landmarker = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(TRACKER.wasmPath), {
    baseOptions: { modelAssetPath: TRACKER.modelPath, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: TRACKER.minDetectionConfidence,
    minHandPresenceConfidence: TRACKER.minPresenceConfidence,
    minTrackingConfidence: TRACKER.minTrackingConfidence,
  });
  // The first detection is slow, so run it on a blank frame before reporting ready.
  const blank = new OffscreenCanvas(CAMERA.width, CAMERA.height);
  blank.getContext('2d')!.fillRect(0, 0, blank.width, blank.height);
  landmarker.detectForVideo(blank.transferToImageBitmap(), 0);
  return landmarker;
}

/**
 * The raw (unmirrored) frame goes to the model, so labels name the user's real
 * hands. Points come out mirrored.
 */
function detect(landmarker: HandLandmarker, { frame, at }: WorkerRequest): void {
  const started = performance.now();
  const aspect = frame.width / frame.height;
  const result = landmarker.detectForVideo(frame, at);
  frame.close();
  const hands = result.landmarks.map((points, i): Detection => ({
    label: result.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
    points: points.map((p) => ({ x: (1 - p.x) * aspect, y: p.y })),
  }));
  scope.postMessage({ type: 'hands', hands, at, costMs: performance.now() - started });
}

function fail(error: unknown): void {
  scope.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
}

async function start(): Promise<void> {
  let delegate = TRACKER.delegate;
  let landmarker: HandLandmarker;
  try {
    landmarker = await load(delegate);
  } catch (error) {
    console.warn(`${delegate} hand tracking is unavailable, trying the other one.`, error);
    delegate = delegate === 'GPU' ? 'CPU' : 'GPU';
    landmarker = await load(delegate);
  }
  scope.onmessage = (event) => {
    try {
      detect(landmarker, event.data);
    } catch (error) {
      fail(error);
    }
  };
  scope.postMessage({ type: 'ready', delegate });
}

start().catch(fail);

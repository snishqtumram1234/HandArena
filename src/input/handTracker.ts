import type { Detection } from './handIdentity';
import type { WorkerReply, WorkerRequest } from './handWorker';

/** Runs hand tracking in a worker so it never delays drawing. */
export class HandTracker {
  onHands: (hands: Detection[], at: number, costMs: number) => void = () => {};
  onError: (message: string) => void = () => {};
  delegate: 'GPU' | 'CPU' = 'GPU';
  private lastVideoTime = -1;
  private busy = false;

  private constructor(private readonly worker: Worker) {}

  static create(): Promise<HandTracker> {
    const worker = new Worker(new URL('./handWorker.ts', import.meta.url), { type: 'module' });
    const tracker = new HandTracker(worker);
    return new Promise((resolve, reject) => {
      const fail = (message: string) => {
        worker.terminate();
        reject(new Error(`Hand tracking could not start: ${message}`));
        tracker.onError(message);
      };
      worker.onerror = (event) => fail(event.message || 'the tracking worker failed to load');
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === 'error') {
          fail(data.message);
        } else if (data.type === 'ready') {
          tracker.delegate = data.delegate;
          resolve(tracker);
        } else {
          tracker.busy = false;
          tracker.onHands(data.hands, data.at, data.costMs);
        }
      };
    });
  }

  /** Sends the newest camera frame, unless the last one is still being processed. */
  async send(video: HTMLVideoElement, now: number): Promise<void> {
    if (this.busy || video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
    this.busy = true;
    this.lastVideoTime = video.currentTime;
    try {
      const frame = await createImageBitmap(video);
      const request: WorkerRequest = { frame, at: now };
      this.worker.postMessage(request, [frame]);
    } catch {
      // The frame was not readable. Try again with the next one.
      this.busy = false;
    }
  }
}

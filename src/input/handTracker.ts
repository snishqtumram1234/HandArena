import type { Detection } from './handIdentity';
import type { WorkerReply, WorkerRequest } from './handWorker';

/** Runs hand tracking in a worker so it never delays drawing. */
export class HandTracker {
  onHands: (hands: Detection[], at: number, costMs: number) => void = () => {};
  onError: (message: string) => void = () => {};
  delegate: 'GPU' | 'CPU' = 'GPU';
  /** Camera frames seen, for the speed display. */
  cameraFrames = 0;
  private busy = false;
  private waiting = false;
  private stopped = false;

  private constructor(private readonly worker: Worker, private readonly video: HTMLVideoElement) {}

  static create(video: HTMLVideoElement): Promise<HandTracker> {
    const worker = new Worker(new URL('./handWorker.ts', import.meta.url), { type: 'module' });
    const tracker = new HandTracker(worker, video);
    return new Promise((resolve, reject) => {
      const fail = (message: string) => {
        tracker.stop();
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
          // A frame that arrived meanwhile goes out at once.
          if (tracker.waiting) void tracker.send();
        }
      };
    });
  }

  /** Starts tracking. Frames are sent the moment the camera delivers them. */
  start(): void {
    const { video } = this;
    const next = () => {
      if (this.stopped) return;
      this.cameraFrames++;
      void this.send();
      video.requestVideoFrameCallback(next);
    };
    video.requestVideoFrameCallback(next);
  }

  stop(): void {
    this.stopped = true;
    this.worker.terminate();
  }

  /** Sends the newest frame. If the last one is still being processed, waits for it. */
  private async send(): Promise<void> {
    this.waiting = this.busy;
    if (this.busy || this.stopped || this.video.readyState < 2) return;
    this.busy = true;
    try {
      const at = performance.now();
      const frame = await createImageBitmap(this.video);
      const request: WorkerRequest = { frame, at };
      this.worker.postMessage(request, [frame]);
    } catch {
      // The frame was not readable. Try again with the next one.
      this.busy = false;
    }
  }
}

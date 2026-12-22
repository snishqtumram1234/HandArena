import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { TRACKER } from '../config';
import type { Detection } from './handIdentity';

export class HandTracker {
  private lastVideoTime = -1;

  private constructor(
    private readonly landmarker: HandLandmarker,
    readonly delegate: 'GPU' | 'CPU',
  ) {}

  /** The first detection is slow, so it runs here, behind the loading message. */
  static async create(video: HTMLVideoElement): Promise<HandTracker> {
    const fileset = await FilesetResolver.forVisionTasks(TRACKER.wasmPath);
    const load = async (delegate: 'GPU' | 'CPU') => {
      const landmarker = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: TRACKER.modelPath, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: TRACKER.minDetectionConfidence,
        minHandPresenceConfidence: TRACKER.minPresenceConfidence,
        minTrackingConfidence: TRACKER.minTrackingConfidence,
      });
      landmarker.detectForVideo(video, performance.now());
      return new HandTracker(landmarker, delegate);
    };
    try {
      return await load('GPU');
    } catch (error) {
      console.warn('GPU hand tracking is unavailable, using CPU.', error);
      return await load('CPU');
    }
  }

  /**
   * Returns null if the camera has no new frame. The raw (unmirrored) video goes
   * to the model, so labels name the user's real hands. Points come out mirrored.
   */
  detect(video: HTMLVideoElement, now: number): Detection[] | null {
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = video.currentTime;
    const aspect = video.videoWidth / video.videoHeight;
    const result = this.landmarker.detectForVideo(video, now);
    return result.landmarks.map((hand, i) => ({
      label: result.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
      points: hand.map((p) => ({ x: (1 - p.x) * aspect, y: p.y })),
    }));
  }
}

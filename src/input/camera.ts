import { CAMERA } from '../config';

export async function startCamera(video: HTMLVideoElement): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This page cannot use the camera. Open it on localhost or over HTTPS.');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: CAMERA.width },
        height: { ideal: CAMERA.height },
        frameRate: { ideal: CAMERA.frameRate },
        facingMode: 'user',
      },
    });
  } catch (error) {
    throw new Error(cameraMessage(error));
  }
  video.srcObject = stream;
  await video.play();
}

function cameraMessage(error: unknown): string {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
      return 'Camera access is blocked. Allow the camera for this site from the address bar, then try again. Also check that Windows privacy settings allow camera access.';
    case 'NotFoundError':
      return 'No camera was found. Connect a webcam, then try again.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera is busy. Close other apps that use it, such as Zoom or Teams, then try again.';
    default:
      return `The camera could not start: ${error instanceof Error ? error.message : String(error)}`;
  }
}

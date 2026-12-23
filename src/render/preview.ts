import { BONES, palmCenter, palmSize } from '../input/landmarks';
import type { Point } from '../input/landmarks';
import type { AuraElement, HandAura } from './handAura';

export interface HandView {
  points: Point[];
  isPower: boolean;
  color: string;
  /** Element burning around the hand, if any, and its strength from 0 to 1. */
  element: AuraElement | null;
  strength: number;
  /** 0 to 1, drawn as a ring. */
  charge: number;
  label: string;
}

export function drawPreview(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  hands: HandView[],
  aura: HandAura,
  dt: number,
): void {
  const { canvas } = ctx;
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  const scale = canvas.height;

  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0);
  ctx.restore();

  for (const hand of hands) drawHand(ctx, hand, scale, aura, dt);
}

function drawHand(ctx: CanvasRenderingContext2D, hand: HandView, scale: number, aura: HandAura, dt: number): void {
  const { points } = hand;
  const center = palmCenter(points);
  const cx = center.x * scale;
  const cy = center.y * scale;
  const radius = palmSize(points) * scale * 1.7;

  if (hand.isPower) {
    const pixels = points.map((p) => ({ x: p.x * scale, y: p.y * scale }));
    aura.draw(ctx, dt, hand.element, pixels, { x: cx, y: cy }, palmSize(points) * scale, hand.strength);
  }

  ctx.strokeStyle = hand.color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b] of BONES) {
    ctx.moveTo(points[a].x * scale, points[a].y * scale);
    ctx.lineTo(points[b].x * scale, points[b].y * scale);
  }
  ctx.stroke();

  ctx.fillStyle = '#fff';
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x * scale, p.y * scale, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hand.charge > 0) {
    ctx.strokeStyle = hand.charge >= 1 ? '#fff' : '#b06cff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.8, -Math.PI / 2, -Math.PI / 2 + hand.charge * Math.PI * 2);
    ctx.stroke();
  }

  const top = Math.min(...points.map((p) => p.y)) * scale;
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  const labelY = Math.max(36, top - 14);
  ctx.strokeText(hand.label, cx, labelY);
  ctx.fillStyle = '#fff';
  ctx.fillText(hand.label, cx, labelY);
}

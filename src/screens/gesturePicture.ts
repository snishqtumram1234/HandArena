import { RAISED } from '../input/handCheck';
import type { CheckShape } from '../input/handCheck';
import type { Side } from '../input/landmarks';

/** A simple hand as the player sees it in the mirror: thumbs point to the middle. */
export function drawGesture(shape: CheckShape, side: Side): SVGSVGElement {
  const make = (tag: string, attributes: Record<string, string | number>) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  };
  const svg = make('svg', { viewBox: '0 0 120 130', 'aria-hidden': 'true' }) as SVGSVGElement;
  // Drawn as a right hand, thumb on the left, and flipped for the left one.
  const hand = make('g', side === 'Left' ? { transform: 'translate(120 0) scale(-1 1)' } : {});
  hand.append(make('line', { x1: 40, y1: 100, x2: 18, y2: 76, class: 'finger' }));
  RAISED[shape].forEach((up, i) => {
    const x = 40 + i * 17;
    const top = up ? [22, 12, 18, 32][i] : 62;
    hand.append(make('line', { x1: x, y1: 76, x2: x, y2: top, class: up ? 'finger up' : 'finger' }));
  });
  hand.append(make('rect', { x: 32, y: 66, width: 68, height: 54, rx: 18, class: 'palm' }));
  svg.append(hand);
  return svg;
}

import { makeWindowClip, type WinBox } from './WindowClip';
import events from '../social/takes/er-window.json';
import type { PEv } from './pointer';

const SIDEBAR: WinBox = [0, 66, 318, 720];
const MAIN: WinBox = [318, 66, 1276, 694];

// Video 55: the ER diagram of a 24-table database, real take of one 1280x720 window (scale 1).
// Clicks (source s): database menu 4.99, ER diagram 7.94 (drawn by ~8.5), six zoom-ins 13.81-19.92, find 23.63 + typing "orders",
// Keys only 29.03, next match 31.94 (re-centres on orders). One cut, at the story jump from "open" to "zoom": 10.2 -> 11.6 (pointer parked, diagram at rest).
const clip = makeWindowClip({
  id: '55',
  file: 'er/t55-window.mp4',
  events: events as PEv[],
  grab: { w: 1280, h: 720 },
  segs: [
    { src: 2.6, frames: 228 },
    { src: 11.6, frames: 690 },
  ],
  cues: [{ at: 2.6, text: 1 }, { at: 8.6, text: 0 }, { at: 22.0, text: 2 }, { at: 28.0, text: 3 }],
  // 9:16: the database sidebar with its menu, then the whole main panel once the diagram opens.
  boxes: [[2.6, SIDEBAR], [7.95, SIDEBAR], [8.6, MAIN]],
  endCard: [4, 5, 6, 7],
});
export const ErDiagram = clip.Wide;
export const ErDiagramVertical = clip.Tall;
export const ER_DIAGRAM_FRAMES = clip.TOTAL;
export const ER_DIAGRAM_VERTICAL_FRAMES = clip.TOTAL;

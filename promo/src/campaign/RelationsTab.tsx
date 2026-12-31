import { makeWindowClip } from './WindowClip';
import events from '../social/takes/relations-window.json';
import type { PEv } from './pointer';

// Video 57: a table's Relations tab (References / Referenced by), one click opens the neighbour table. One continuous take, no cut.
// Clicks (source s): Relations 4.71, customers row 9.12 (the table opens), Relations of customers 13.32.
const clip = makeWindowClip({
  id: '57',
  file: 'relations/t57-window.mp4',
  events: events as PEv[],
  grab: { w: 1280, h: 720 },
  segs: [{ src: 2.6, frames: 441 }],
  cues: [{ at: 2.6, text: 0 }, { at: 3.9, text: 1 }, { at: 7.9, text: 2 }, { at: 12.1, text: 3 }],
  boxes: [[0, [318, 66, 1276, 694]]], // 9:16: the whole main panel (tabs, Relations, the neighbour table)
  endCard: [4, 5, 6, 7],
});
export const RelationsTab = clip.Wide;
export const RelationsTabVertical = clip.Tall;
export const RELATIONS_FRAMES = clip.TOTAL;

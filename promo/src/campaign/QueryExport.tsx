import { makeWindowClip, type WinBox } from './WindowClip';
import events from '../social/takes/query-export-window.json';
import type { PEv } from './pointer';

const MAIN: WinBox = [318, 66, 1276, 694];
const MENU: WinBox = [1080, 300, 1274, 706];
const DIALOG: WinBox = [198, 78, 1082, 642];

// Video 61: write a query, run it, export the rows to CSV through the system save dialog. One continuous take, no cut.
// Clicks (source s): editor 4.46, typing, Run 10.59, Export 14.46, CSV 16.83 (dialog), exports folder 20.50, Save 23.58
// ("Saved to /root/exports/results.csv" by 24.1).
const clip = makeWindowClip({
  id: '61',
  file: 'query-export/t61-window.mp4',
  events: events as PEv[],
  grab: { w: 1280, h: 720 },
  segs: [{ src: 2.6, frames: 732 }],
  cues: [{ at: 2.6, text: 0 }, { at: 9.6, text: 1 }, { at: 12.6, text: 2 }, { at: 15.0, text: 3 }],
  // 9:16: the main panel, the Export menu, the save dialog, the main panel with the "Saved to" toast.
  boxes: [[2.6, MAIN], [14.7, MAIN], [15.2, MENU], [16.9, MENU], [17.45, DIALOG], [23.65, DIALOG], [24.2, MAIN]],
  endCard: [4, 5, 6, 7],
});
export const QueryExport = clip.Wide;
export const QueryExportVertical = clip.Tall;
export const QUERY_EXPORT_FRAMES = clip.TOTAL;

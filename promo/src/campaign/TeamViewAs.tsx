import { makeWindowClip, type WinBox } from './WindowClip';
import events from '../social/takes/team-view-as-window.json';
import type { PEv } from './pointer';

const WINDOW: WinBox = [0, 0, 1280, 720];
const PANEL: WinBox = [962, 165, 1280, 720];
const ACCESS: WinBox = [983, 200, 1280, 720];
const MEMBERS: WinBox = [84, 170, 950, 490];

// Video 62: View as (read-only preview of what a member can access) and the team auto-lock policy, Business plan. One continuous take, no cut.
// Clicks (source s): edit @sam 4.78, "See what @sam can access" 8.17 (preview by ~8.7), Exit 14.74, Security 17.97, Enforce auto-lock 21.95 ("Lock policy saved").
const clip = makeWindowClip({
  id: '62',
  file: 'team-view-as/t62-window.mp4',
  events: events as PEv[],
  grab: { w: 1280, h: 720 },
  segs: [{ src: 2.6, frames: 702 }],
  cues: [{ at: 2.6, text: 0 }, { at: 16.5, text: 1 }],
  // 9:16: whole window, @sam's side panel, whole window in View as, @sam's access panel, whole window for Exit,
  // members toolbar and list, Security policy panel, whole window for the "Lock policy saved" toast.
  boxes: [
    [2.6, WINDOW], [4.95, WINDOW], [5.5, PANEL], [8.2, PANEL], [8.8, WINDOW], [10.0, WINDOW], [10.6, ACCESS], [13.6, ACCESS], [14.2, WINDOW],
    [15.0, WINDOW], [15.6, MEMBERS], [18.1, MEMBERS], [18.7, PANEL], [22.2, PANEL], [22.8, WINDOW],
  ],
  endCard: [2, 3, 4, 5],
});
export const TeamViewAs = clip.Wide;
export const TeamViewAsVertical = clip.Tall;
export const TEAM_VIEW_AS_FRAMES = clip.TOTAL;

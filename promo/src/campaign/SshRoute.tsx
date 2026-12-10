import { makeWindowClip, type WinBox } from './WindowClip';
import events from '../social/takes/ssh-route-window.json';
import type { PEv } from './pointer';

const CARDS: WinBox = [88, 228, 880, 462];
const PANEL: WinBox = [962, 165, 1280, 720];
const WINDOW: WinBox = [0, 0, 1280, 720];

// Video 59: a PostgreSQL host reached through an SSH host (Hosts Chaining). One continuous take, no cut.
// Clicks (source s): edit host 4.18, scroll 6.0-6.5, Hosts Chaining 8.46, Add Jump Host 10.99, pick deploy@10.20.0.11 13.34, back 16.02,
// Connect 19.08 (session open by 19.75, status bar "Connected via deploy@10.20.0.11:22").
const clip = makeWindowClip({
  id: '59',
  file: 'ssh-route/t59-window.mp4',
  events: events as PEv[],
  grab: { w: 1280, h: 720 },
  segs: [{ src: 2.6, frames: 606 }],
  cues: [{ at: 2.6, text: 0 }, { at: 7.6, text: 1 }, { at: 19.1, text: 2 }],
  // 9:16: the host cards, the Edit Host side panel for the whole chaining story, then the whole window once connected.
  boxes: [[2.6, CARDS], [4.25, CARDS], [4.8, PANEL], [19.15, PANEL], [19.8, WINDOW]],
  endCard: [3, 4, 5, 6],
});
export const SshRoute = clip.Wide;
export const SshRouteVertical = clip.Tall;
export const SSH_ROUTE_FRAMES = clip.TOTAL;

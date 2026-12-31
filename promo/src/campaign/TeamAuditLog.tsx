import { makeWindowClip } from './WindowClip';
import events from '../social/takes/team-audit-log-window.json';
import type { PEv } from './pointer';

// Video 60: the team audit log, filtered by member. One continuous take, no cut. The events listed are the real ones
// recorded by this isolated server (invites, joins, role changes, connections to web-01 by sam).
// Clicks (source s): Logs 4.61, actor filter 9.18, sam 11.87 (filtered list by ~12.2).
const clip = makeWindowClip({
  id: '60',
  file: 'team-audit-log/t60-window.mp4',
  events: events as PEv[],
  grab: { w: 1280, h: 720 },
  segs: [{ src: 2.6, frames: 402 }],
  cues: [{ at: 2.6, text: 0 }, { at: 8.0, text: 1 }],
  // 9:16: the whole window, the open actor menu with its toolbar buttons, then the whole filtered log panel.
  boxes: [[2.6, [0, 0, 1280, 720]], [9.3, [0, 0, 1280, 720]], [9.8, [270, 172, 457, 400]], [11.9, [270, 172, 457, 400]], [12.5, [76, 170, 1276, 720]]],
  endCard: [2, 3, 4, 5],
});
export const TeamAuditLog = clip.Wide;
export const TeamAuditLogVertical = clip.Tall;
export const TEAM_AUDIT_LOG_FRAMES = clip.TOTAL;

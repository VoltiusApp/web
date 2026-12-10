import type { PEv as Ev } from './pointer';
import { makeSplitClip } from './SplitClip';
import take from '../social/takes/team-connect-only-split.json';

// Video 58: Connect-only. One real take, two app instances side by side on the same screen and clock, same team vault:
// left the admin, right Sam, a member with the Connect-only role.
// Admin: edit web-01 3.73, scroll to Password, reveal 7.41 (a made-up test secret). Sam: the edit pencil is disabled
// ("You don't have permission to edit this", hover ~10-12), double-click web-01 13.27, terminal on web-01, `hostname` typed, Enter 16.67.
// No cut.
const clip = makeSplitClip({
  id: '58',
  file: 'team-connect-only/t58-split.mp4',
  events: take as Ev[],
  segs: [{ src: 2.4, frames: 486 }],
  cues: [{ at: 2.4, text: 0 }, { at: 9.4, text: 1 }, { at: 13.0, text: 2 }],
  tags: ['You · Admin', 'Sam · Contractor (Connect-only)'],
  endCard: [3, 4, 5, 6],
  idleFade: true,
});

export const TeamConnectOnly = clip.Wide;
export const TeamConnectOnlyVertical = clip.Tall;
export const TEAM_CONNECT_ONLY_FRAMES = clip.TOTAL;

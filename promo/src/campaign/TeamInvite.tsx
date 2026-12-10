import type { PEv as Ev } from './pointer';
import { makeSplitClip } from './SplitClip';
import take from '../social/takes/team-invite-split.json';

// Video 56: share a team vault. One real take, two app instances side by side on the same screen and clock:
// left the owner (Production team vault, 4 hosts), right Maya, a teammate with an empty app.
// Owner: Invite 5.15, email typed 6.82-8.89, Send 10.40. Maya: the invitation shows up live (~10.5), open it 13.03, Accept 15.09, vault 17.25.
// Owner duplicates db-01 at 22.00 and renames the copy db-02 (Enter 25.28): Maya's list updates live (copy by 22.9, rename by 25.8).
// One cut (18.1 -> 19.1), where the story jumps from "Maya has the hosts" to "the owner adds one"; no cut hides a wait.
const clip = makeSplitClip({
  id: '56',
  file: 'team-invite/t56-split.mp4',
  events: take as Ev[],
  segs: [
    { src: 3.0, frames: 453 },
    { src: 19.1, frames: 213 },
  ],
  cues: [{ at: 3.0, text: 0 }, { at: 5.0, text: 1 }, { at: 11.5, text: 2 }, { at: 19.1, text: 3 }],
  tags: ['You', 'Maya · new teammate'],
  pulse: { from: 10.4, to: 10.52, a: [1114, 343], b: [1236, 258] },
  endCard: [4, 5, 6, 7],
});

export const TeamInvite = clip.Wide;
export const TeamInviteVertical = clip.Tall;
export const TEAM_INVITE_FRAMES = clip.TOTAL;

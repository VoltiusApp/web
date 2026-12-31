// The recorded pointer path of a capture take, cleaned of the capture script's own wobble.
// While the take was recorded the script nudged the pointer by 2-3 px every ~120 ms to keep the display repainting ("jig").
// Those samples are not user motion: samples closer than DEAD px to the position the pointer settled on are folded into that stop,
// so a pointer that did not move is perfectly still. Real moves are replayed by linear interpolation between recorded samples, nothing else.
export type PEv = { t: number; e: string; x: number; y: number; l: string };
export type Stop = { x: number; y: number; t0: number; t1: number };

const DEAD = 6;
const MAX_GAP = 250;

export const stopsOf = (events: PEv[]): Stop[] => {
  const stops: Stop[] = [];
  for (const m of events) {
    if (m.e !== 'm') continue;
    const last = stops[stops.length - 1];
    if (last && Math.hypot(m.x - last.x, m.y - last.y) <= DEAD) last.t1 = m.t;
    else stops.push({ x: m.x, y: m.y, t0: m.t, t1: m.t });
  }
  return stops;
};

/** Pointer position in screen px at `ms` of the recording. */
export const pointerAt = (stops: Stop[], ms: number): { x: number; y: number } => {
  let i = 0;
  while (i + 1 < stops.length && stops[i + 1].t0 <= ms) i++;
  const s = stops[i];
  const n = stops[i + 1];
  if (n && ms > s.t1 && n.t0 - s.t1 <= MAX_GAP) {
    const k = (ms - s.t1) / (n.t0 - s.t1);
    return { x: s.x + (n.x - s.x) * k, y: s.y + (n.y - s.y) * k };
  }
  return { x: s.x, y: s.y };
};

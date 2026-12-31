import React from 'react';
import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Background } from '../components/Background';
import { Caption, type CaptionCue } from '../components/Caption';
import { Logo } from '../components/Logo';
import { ACCENT_GRADIENT, C, FPS, MONO, SANS } from '../theme';
import type { PEv as Ev } from './pointer';
import { Pointer, Ring } from './marks';
import copyJson from './copy.json';
import { pointerAt, stopsOf } from './pointer';

// Split-screen capture clip (videos 56, 58): ONE real take of two app instances on the same screen, same clock.
// The grab is 2400x800 screen px starting at screen y 50: two 1200x800 windows, the left one at x 0, the right one at x 1200.
// The footage file is that grab scaled to any 3:1 size. Event coordinates are screen px.
// 16:9 puts the two windows side by side, 9:16 stacks them. Cuts only where the story jumps, never inside an action, never to hide a wait.
export type SplitSeg = { src: number; frames: number };
export type SplitScene = {
  id: string;
  file: string;
  events: Ev[];
  segs: SplitSeg[];
  cues: { at: number; text: number }[]; // at = source second
  tags: [string, string]; // left (top) window, right (bottom) window
  pulse?: { from: number; to: number; a: [number, number]; b: [number, number] }; // source seconds, screen px
  endCard: [number, number, number, number]; // copy indexes: brand, tagline, subline, url
  idleFade?: boolean; // the drawn pointer dims while it rests, so it does not hide a tooltip it opened
};

const WIN = 1200;
const TOP = 50;
const FADE = 4;
const END_FRAMES = 138;
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const TAG_COLORS = [C.cyan, C.amber];

type Layout = { w: number; panes: [number, number][]; tagDy: number; pk: number; rk: number; caption: { pad: string; size: number } };
const WIDE: Layout = { w: 920, panes: [[28, 300], [972, 300]], tagDy: -50, pk: 0.8, rk: 0.75, caption: { pad: '64px 0 0 28px', size: 60 } };
const TALL: Layout = { w: 1080, panes: [[0, 340], [0, 1150]], tagDy: -52, pk: 0.9, rk: 0.85, caption: { pad: '110px 60px 0 60px', size: 56 } };

export const makeSplitClip = (scene: SplitScene) => {
  const COPY = (copyJson as Record<string, string[]>)[scene.id];
  const segs = scene.segs;
  const starts = segs.reduce<number[]>((a, s, i) => (a.push(i ? a[i - 1] + segs[i - 1].frames : 0), a), []);
  const END_AT = starts[segs.length - 1] + segs[segs.length - 1].frames;
  const TOTAL = END_AT + END_FRAMES;
  const stops = stopsOf(scene.events);
  const clicks = scene.events.filter((e) => e.e === 'c' && !e.l.endsWith('_prep'));

  // How long (ms) the recorded pointer has been at rest at `ms`: 0 while it travels between two stops.
  const idleOf = (ms: number) => {
    let i = 0;
    while (i + 1 < stops.length && stops[i + 1].t0 <= ms) i++;
    const s = stops[i]; const n = stops[i + 1];
    if (!s) return 0;
    return n && ms > s.t1 && n.t0 - s.t1 <= 250 ? 0 : ms - s.t0;
  };

  // Source second -> output frame (null when that moment is cut).
  const outOf = (src: number) => {
    for (let i = 0; i < segs.length; i++) {
      const f = (src - segs[i].src) * FPS;
      if (f >= 0 && f < segs[i].frames) return Math.round(starts[i] + f);
    }
    return null;
  };
  const clickFrames = clicks.map((c) => outOf(c.t / 1000)).filter((f): f is number => f !== null);
  const cueFrames = scene.cues.map((c) => ({ from: outOf(c.at) ?? 0, text: COPY[c.text] }));
  const cues: CaptionCue[] = cueFrames.map((c, k) => ({ from: c.from + (k === 0 ? 6 : 0), to: k + 1 < cueFrames.length ? cueFrames[k + 1].from : END_AT, text: c.text }));

  const Pane: React.FC<{ L: Layout; idx: 0 | 1; seg: SplitSeg; t: number }> = ({ L, idx, seg, t }) => {
    const s = L.w / WIN;
    const h = Math.round(800 * s);
    const [px, py] = L.panes[idx];
    const map = (x: number, y: number) => ({ x: (x - idx * WIN) * s, y: (y - TOP) * s });
    const cur = pointerAt(stops, t * 1000);
    const p = map(cur.x, cur.y);
    const dim = scene.idleFade ? 1 - 0.75 * clamp01((idleOf(t * 1000) - 450) / 250) : 1;
    const pressed = clicks.some((c) => t >= c.t / 1000 && t < c.t / 1000 + 0.14);
    const mine = clicks.filter((c) => (c.x >= WIN ? 1 : 0) === idx);
    return (
      <div style={{ position: 'absolute', left: px, top: py, width: L.w, height: h }}>
        <div style={{ position: 'absolute', inset: -40, borderRadius: 60, background: `radial-gradient(ellipse at 50% 30%, ${idx ? 'rgba(251,191,36,0.10)' : 'rgba(34,211,238,0.14)'}, transparent 70%)`, filter: 'blur(26px)' }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: 14, overflow: 'hidden', background: '#0b0f17', boxShadow: '0 40px 120px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.10)' }}>
          <OffthreadVideo src={staticFile(scene.file)} startFrom={Math.round(seg.src * FPS)} muted style={{ position: 'absolute', left: -idx * L.w, top: 0, width: 2 * L.w, height: h }} />
          {mine.map((c) => { const q = map(c.x, c.y); return <Ring key={c.t} x={q.x} y={q.y} t={t} click={c.t} k={L.rk} />; })}
          <div style={{ opacity: dim }}><Pointer x={p.x} y={p.y} pressed={pressed} k={L.pk} /></div>
        </div>
      </div>
    );
  };

  const Tag: React.FC<{ L: Layout; idx: 0 | 1 }> = ({ L, idx }) => {
    const [px, py] = L.panes[idx];
    return (
      <div style={{ position: 'absolute', left: px + (L === TALL ? 40 : 0), top: py + L.tagDy, display: 'flex', alignItems: 'center', gap: 12, padding: '7px 18px 7px 14px', borderRadius: 999, background: 'rgba(17,19,28,0.9)', border: `1px solid ${TAG_COLORS[idx]}55`, fontFamily: SANS, fontSize: 26, fontWeight: 600, color: C.text }}>
        <div style={{ width: 12, height: 12, borderRadius: 6, background: TAG_COLORS[idx], boxShadow: `0 0 12px ${TAG_COLORS[idx]}` }} />
        {scene.tags[idx]}
      </div>
    );
  };

  // A light that travels from one window to the other (motion graphics over the real footage).
  const Pulse: React.FC<{ L: Layout; t: number }> = ({ L, t }) => {
    const P = scene.pulse;
    if (!P || t < P.from - 0.05 || t > P.to + 0.6) return null;
    const s = L.w / WIN;
    const at = ([x, y]: [number, number]) => { const i = x >= WIN ? 1 : 0; return { x: L.panes[i][0] + (x - i * WIN) * s, y: L.panes[i][1] + (y - TOP) * s }; };
    const a = at(P.a); const b = at(P.b);
    const k = ease(clamp01((t - P.from) / (P.to - P.from)));
    const fade = t > P.to ? 1 - clamp01((t - P.to) / 0.6) : clamp01((t - P.from + 0.05) / 0.1);
    const dx = a.x + (b.x - a.x) * k; const dy = a.y + (b.y - a.y) * k;
    return (
      <svg width={L === TALL ? 1080 : 1920} height={L === TALL ? 1920 : 1080} style={{ position: 'absolute', left: 0, top: 0, opacity: fade, overflow: 'visible' }}>
        <defs>
          <linearGradient id="pulse" gradientUnits="userSpaceOnUse" x1={a.x} y1={a.y} x2={b.x} y2={b.y}>
            <stop offset="0" stopColor={C.cyan} stopOpacity={0.15} />
            <stop offset="1" stopColor={C.cyan} stopOpacity={0.9} />
          </linearGradient>
        </defs>
        <line x1={a.x} y1={a.y} x2={dx} y2={dy} stroke="url(#pulse)" strokeWidth={5} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 10px ${C.cyan})` }} />
        <circle cx={dx} cy={dy} r={11} fill="#ffffff" style={{ filter: `drop-shadow(0 0 16px ${C.cyan}) drop-shadow(0 0 6px ${C.cyan})` }} />
      </svg>
    );
  };

  const Shot: React.FC<{ L: Layout; seg: SplitSeg; index: number }> = ({ L, seg, index }) => {
    const f = useCurrentFrame();
    const t = seg.src + f / FPS;
    const op = index === 0 ? 1 : clamp01(f / FADE);
    return (
      <AbsoluteFill style={{ opacity: op }}>
        <Pane L={L} idx={0} seg={seg} t={t} />
        <Pane L={L} idx={1} seg={seg} t={t} />
        <Pulse L={L} t={t} />
      </AbsoluteFill>
    );
  };

  const [iB, iT, iS, iU] = scene.endCard;
  const EndCard: React.FC = () => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();
    const p = spring({ frame, fps, config: { damping: 14, stiffness: 100 } });
    const fade = (d: number) => interpolate(frame - d, [0, 14], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 40, transform: `scale(${0.85 + p * 0.15})`, opacity: p }}>
          <Logo size={170} />
          <div style={{ fontFamily: SANS, fontSize: 150, fontWeight: 800, letterSpacing: '-0.05em', color: C.text }}>{COPY[iB]}</div>
        </div>
        <div style={{ fontFamily: SANS, fontSize: 42, fontWeight: 500, color: C.text, marginTop: 40, opacity: fade(10), textAlign: 'center', padding: '0 60px' }}>{COPY[iT]}</div>
        <div style={{ fontFamily: SANS, fontSize: 28, color: C.muted, marginTop: 30, opacity: fade(18), textAlign: 'center', padding: '0 60px' }}>{COPY[iS]}</div>
        <div style={{ fontFamily: MONO, fontSize: 56, fontWeight: 600, marginTop: 56, color: 'transparent', backgroundImage: ACCENT_GRADIENT, WebkitBackgroundClip: 'text', backgroundClip: 'text', opacity: fade(26), transform: `translateY(${(1 - fade(26)) * 20}px)` }}>{COPY[iU]}</div>
      </AbsoluteFill>
    );
  };

  const Clip: React.FC<{ L: Layout }> = ({ L }) => {
    const frame = useCurrentFrame();
    const op = interpolate(frame, [END_AT, END_AT + 12], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const tagIn = interpolate(frame, [4, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ fontFamily: SANS }}>
        <Background />
        <AbsoluteFill style={{ opacity: op }}>
          {segs.map((s, i) => (
            <Sequence key={i} from={starts[i]} durationInFrames={s.frames + (i < segs.length - 1 ? FADE : 12)} layout="none"><Shot L={L} seg={s} index={i} /></Sequence>
          ))}
          <AbsoluteFill style={{ opacity: tagIn }}><Tag L={L} idx={0} /><Tag L={L} idx={1} /></AbsoluteFill>
          <AbsoluteFill style={{ padding: L.caption.pad }}><Caption cues={cues} frame={frame} size={L.caption.size} /></AbsoluteFill>
        </AbsoluteFill>
        <Sequence from={END_AT}><EndCard /></Sequence>
      </AbsoluteFill>
    );
  };

  const Wide: React.FC = () => <Clip L={WIDE} />;
  const Tall: React.FC = () => <Clip L={TALL} />;
  return { Wide, Tall, TOTAL, END_AT, starts, clickFrames, outOf };
};

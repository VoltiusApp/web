import React from 'react';
import { AbsoluteFill, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Background } from '../components/Background';
import { Caption, type CaptionCue } from '../components/Caption';
import { Logo } from '../components/Logo';
import { ACCENT_GRADIENT, C, FPS, MONO, SANS } from '../theme';
import { Pointer, Ring } from './marks';
import copyJson from './copy.json';
import { pointerAt, stopsOf, type PEv } from './pointer';

// Single-window capture clip (videos 55, 57, 59, 60, 61, 62): ONE real take of one app window grabbed at the top-left of the screen.
// The footage is that grab (grab.w x grab.h); event coordinates are screen px, so they are footage px.
// 16:9 shows the whole window, always (no punch-in: it sliced the sidebar and titles at the window edges).
// 9:16 shows one complete UI region at a time: a box [x0, y0, x1, y1] in footage px (the whole window, a panel, a dialog,
// a menu), fitted into the view and clipped to the box, so no held shot slices a panel or a word at its edges.
// Boxes are keyed on source seconds; between two keys the box eases from one to the other (repeat a box to hold it).
// Cuts only where the story jumps, never inside an action, never to hide a wait.
export type WinSeg = { src: number; frames: number };
export type WinBox = [x0: number, y0: number, x1: number, y1: number];
export type WinScene = {
  id: string;
  file: string;
  events: PEv[];
  grab: { w: number; h: number };
  segs: WinSeg[];
  cues: { at: number; text: number }[]; // at = source second, text = index in copy.json[id]
  boxes: [number, WinBox][]; // 9:16 framing keys: [source second, box]
  endCard: [number, number, number, number]; // copy indexes: brand, tagline, subline, url
};

const FADE = 4;
const END_FRAMES = 138;
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// 16:9: the whole window, centred under the caption.
const VIEW_W = 1520;
const VIEW_X = (1920 - VIEW_W) / 2;
// 9:16: the box is fitted into this area under the caption (upscale capped so the 720p footage stays legible).
const VV_X = 30;
const VV_W = 1020;
const VV_Y = 300;
const VV_H = 1500;
const VV_ZMAX = 2.4;

export const makeWindowClip = (scene: WinScene) => {
  const COPY = (copyJson as Record<string, string[]>)[scene.id];
  const { w: GW, h: GH } = scene.grab;
  const segs = scene.segs;
  const starts = segs.reduce<number[]>((a, s, i) => (a.push(i ? a[i - 1] + segs[i - 1].frames : 0), a), []);
  const END_AT = starts[segs.length - 1] + segs[segs.length - 1].frames;
  const TOTAL = END_AT + END_FRAMES;
  const stops = stopsOf(scene.events);
  const clicks = scene.events.filter((e) => e.e === 'c');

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

  const boxAt = (t: number): WinBox => {
    const K = scene.boxes;
    if (t <= K[0][0]) return K[0][1];
    for (let i = 1; i < K.length; i++) {
      if (t <= K[i][0]) {
        const k = ease(clamp01((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])));
        const a = K[i - 1][1]; const b = K[i][1];
        return [0, 1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * k) as WinBox;
      }
    }
    return K[K.length - 1][1];
  };

  const Footage: React.FC<{ seg: WinSeg }> = ({ seg }) => (
    <OffthreadVideo src={staticFile(scene.file)} startFrom={Math.round(seg.src * FPS)} muted style={{ width: GW, height: GH }} />
  );

  const Marks: React.FC<{ t: number; map: (x: number, y: number) => { x: number; y: number }; rk: number; pk: number }> = ({ t, map, rk, pk }) => {
    const p = pointerAt(stops, t * 1000);
    const cur = map(p.x, p.y);
    const pressed = clicks.some((c) => t >= c.t / 1000 && t < c.t / 1000 + 0.14);
    return (
      <>
        {clicks.map((c) => { const q = map(c.x, c.y); return <Ring key={c.t} x={q.x} y={q.y} t={t} click={c.t} k={rk} />; })}
        <Pointer x={cur.x} y={cur.y} pressed={pressed} k={pk} />
      </>
    );
  };

  const K = VIEW_W / GW;
  const VIEW_H = Math.round(GH * K);
  const VIEW_Y = 1050 - VIEW_H;

  const Shot: React.FC<{ seg: WinSeg; index: number }> = ({ seg, index }) => {
    const f = useCurrentFrame();
    const t = seg.src + f / FPS;
    const op = index === 0 ? 1 : clamp01(f / FADE);
    return (
      <div style={{ position: 'absolute', left: VIEW_X, top: VIEW_Y, width: VIEW_W, height: VIEW_H, opacity: op }}>
        <div style={{ position: 'absolute', inset: -70, borderRadius: 80, background: 'radial-gradient(ellipse at 50% 30%, rgba(34,211,238,0.18), transparent 70%)', filter: 'blur(30px)' }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: 18, overflow: 'hidden', background: '#0b0f17', boxShadow: '0 60px 160px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.10)' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, width: GW, height: GH, transform: `scale(${K})`, transformOrigin: '0 0' }}>
            <Footage seg={seg} />
            <Marks t={t} map={(x, y) => ({ x, y })} rk={0.7} pk={0.62} />
          </div>
        </div>
      </div>
    );
  };

  const ShotV: React.FC<{ seg: WinSeg; index: number }> = ({ seg, index }) => {
    const f = useCurrentFrame();
    const t = seg.src + f / FPS;
    const [x0, y0, x1, y1] = boxAt(t);
    const z = Math.min(VV_W / (x1 - x0), VV_H / (y1 - y0), VV_ZMAX);
    const cw = (x1 - x0) * z; const ch = (y1 - y0) * z;
    const op = index === 0 ? 1 : clamp01(f / FADE);
    return (
      <div style={{ position: 'absolute', left: VV_X + (VV_W - cw) / 2, top: VV_Y + (VV_H - ch) / 2, width: cw, height: ch, opacity: op }}>
        <div style={{ position: 'absolute', inset: -60, borderRadius: 70, background: 'radial-gradient(ellipse at 50% 30%, rgba(34,211,238,0.16), transparent 70%)', filter: 'blur(30px)' }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: 16, overflow: 'hidden', background: '#0b0f17', boxShadow: '0 50px 140px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.10)' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, width: GW, height: GH, transform: `translate(${-x0 * z}px, ${-y0 * z}px) scale(${z})`, transformOrigin: '0 0' }}>
            <Footage seg={seg} />
          </div>
          <Marks t={t} map={(x, y) => ({ x: (x - x0) * z, y: (y - y0) * z })} rk={1.1} pk={0.9} />
        </div>
      </div>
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

  const Wide: React.FC = () => {
    const frame = useCurrentFrame();
    const op = interpolate(frame, [END_AT, END_AT + 12], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ fontFamily: SANS }}>
        <Background />
        <AbsoluteFill style={{ opacity: op }}>
          {segs.map((s, i) => (
            <Sequence key={i} from={starts[i]} durationInFrames={s.frames + (i < segs.length - 1 ? FADE : 12)} layout="none"><Shot seg={s} index={i} /></Sequence>
          ))}
          <AbsoluteFill style={{ padding: '56px 0 0 200px' }}><Caption cues={cues} frame={frame} size={58} /></AbsoluteFill>
        </AbsoluteFill>
        <Sequence from={END_AT}><EndCard /></Sequence>
      </AbsoluteFill>
    );
  };

  const Tall: React.FC = () => {
    const frame = useCurrentFrame();
    const op = interpolate(frame, [END_AT, END_AT + 12], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ fontFamily: SANS }}>
        <Background />
        <AbsoluteFill style={{ opacity: op }}>
          {segs.map((s, i) => (
            <Sequence key={i} from={starts[i]} durationInFrames={s.frames + (i < segs.length - 1 ? FADE : 12)} layout="none"><ShotV seg={s} index={i} /></Sequence>
          ))}
          <AbsoluteFill style={{ padding: '96px 70px 0 70px' }}><Caption cues={cues} frame={frame} size={60} /></AbsoluteFill>
        </AbsoluteFill>
        <Sequence from={END_AT}><EndCard /></Sequence>
      </AbsoluteFill>
    );
  };

  return { Wide, Tall, TOTAL, END_AT, starts, clickFrames, outOf };
};

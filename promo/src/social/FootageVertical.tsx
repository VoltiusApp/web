import React from 'react';
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { Background } from '../components/Background';
import { Caption } from '../components/Caption';
import type { Timeline } from '../components/take';
import { EndCard } from '../scenes/EndCard';
import { C, FPS, MONO, SANS } from '../theme';
import { SCREEN_W } from '../../../shared/devices/Laptop';
import type { Cam } from '../../../shared/devices/Stage';
import { keyframes } from '../../../shared/devices/motion';
import { type CamKey, END_FADE, FootageClip, lookOf, Screen, type Device } from './FootageClip';

// A generic 9:16 cut of any FootageClip clip: the same takes, cuts, captions, footer and end card, the camera re-framed for a 1080x1920 canvas.
// It reads the props the 16:9 clip hands to FootageClip, so a clip family needs no vertical code of its own (see verticalOf).
// The 16:9 shot is a 3D camera on a laptop or a floating window; here the recorded screen is a flat card and each shot is a crop rectangle of the recording.
// A wide shot shows the whole capture, fitted to the canvas width. A zoom is given as a rect [u, v, w] (centre and width in recorded px) chosen to frame a
// complete panel, dialog or run of terminal lines; without one, the crop is derived from the 16:9 camera (see look2D).
// No sound: render-all adds a silent audio track to every file.


/** A crop of the recording in recorded px: centre (u, v) and width w. The canvas shows it at 1080 / w. */
export type Rect = [u: number, v: number, w: number];

type FootageProps = React.ComponentProps<typeof FootageClip>;

const REC = { w: 1280, h: 800 };
const VIEW = { w: 1080, h: 1390, y: 292 };
const PX: Record<Device, number> = { window: 1500 / REC.w, laptop: SCREEN_W / REC.w };
const FIT = VIEW.w / REC.w;
const SHARE = 0.8;
const MAX_ZOOM = 2.2;

type Look2D = { u: number; v: number; z: number };

const look2D = (c: Cam, rect: Rect | null): Look2D => {
  if (rect) return { u: rect[0], v: rect[1], z: VIEW.w / rect[2] };
  const l = lookOf(c);
  if (!l || l.wide) return { u: REC.w / 2, v: REC.h / 2, z: FIT };
  return { u: l.u, v: l.v, z: Math.min(MAX_ZOOM, Math.max(FIT, SHARE * PX[l.device] * l.s)) };
};

// Offset of the card along one axis: the focus point at the middle of the view, never leaving a gap while the card is larger than the view, centred otherwise.
const place = (focus: number, z: number, size: number, box: number) => {
  const card = size * z;
  return card >= box ? Math.min(0, Math.max(box - card, box / 2 - focus * z)) : (box - card) / 2;
};

export const FootageVertical: React.FC<FootageProps & { rects?: (Rect | null)[] }> = ({ tl, cams, cues, headline, footer, rects = [] }) => {
  const frame = useCurrentFrame();
  const endAt = tl.frames - END_FADE;
  const fadeOut = interpolate(frame, [endAt, tl.frames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const keys: [number, Look2D][] = cams.map(([f, c]: CamKey, i) => [f, look2D(c, rects[i] ?? null)]);
  const { u, v, z } = keyframes(frame, keys);
  const x = place(u, z, REC.w, VIEW.w);
  const y = place(v, z, REC.h, VIEW.h);
  return (
    <AbsoluteFill style={{ fontFamily: SANS }}>
      <Background />
      <AbsoluteFill style={{ opacity: fadeOut }}>
        <div style={{ position: 'absolute', left: 0, top: VIEW.y, width: VIEW.w, height: VIEW.h, overflow: 'hidden', WebkitMaskImage: 'linear-gradient(180deg, transparent 0, #000 40px, #000 calc(100% - 40px), transparent 100%)' }}>
          <div
            style={{
              position: 'absolute', left: 0, top: 0, width: REC.w, height: REC.h, transform: `translate(${x}px, ${y}px) scale(${z})`, transformOrigin: '0 0',
              borderRadius: 14 / z, overflow: 'hidden', background: '#0b0f17', boxShadow: `0 0 0 ${1 / z}px rgba(255,255,255,0.10), 0 ${30 / z}px ${80 / z}px rgba(0,0,0,0.6)`,
            }}
          >
            <Screen tl={tl} frame={frame} width={REC.w} />
          </div>
        </div>
        <AbsoluteFill style={{ padding: '84px 70px 0 70px', height: 292 }}>
          <Caption cues={cues} frame={frame} size={62} />
        </AbsoluteFill>
        {footer && <div style={{ position: 'absolute', left: 72, top: 258, width: 940, fontFamily: MONO, fontSize: 23, color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden' }}>{footer}</div>}
      </AbsoluteFill>
      <Sequence from={endAt}>
        <EndCard headline={headline} />
      </Sequence>
    </AbsoluteFill>
  );
};

/** The 9:16 cut of a clip component: call it with the 16:9 clip's props, e.g. `verticalOf(Clip({ id }), rects)`. `rects[i]` frames the clip's i-th camera. */
export const verticalOf = (clip: React.ReactNode | Promise<React.ReactNode>, rects: (Rect | null)[] = []) => {
  if (!React.isValidElement(clip) || clip.type !== FootageClip) throw new Error('verticalOf: not a FootageClip clip');
  return <FootageVertical {...(clip.props as FootageProps)} rects={rects} />;
};

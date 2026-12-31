import React from 'react';
import { C } from '../theme';

// Motion-graphics marks drawn over real footage: the replayed pointer and the ring around a recorded click.
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export const Pointer: React.FC<{ x: number; y: number; pressed: boolean; k?: number }> = ({ x, y, pressed, k = 1 }) => (
  <svg width={70 * k} height={70 * k} viewBox="0 0 24 24" style={{ position: 'absolute', left: x - 3 * k, top: y - 2 * k, overflow: 'visible', transform: `scale(${pressed ? 0.85 : 1})`, transformOrigin: `${3 * k}px ${2 * k}px`, filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.6))' }}>
    <path d="M3 2 L3 18.5 L7.4 14.6 L10.3 21 L13 19.8 L10.2 13.6 L16 13.4 Z" fill="#ffffff" stroke="#05060a" strokeWidth={1.3} strokeLinejoin="round" />
  </svg>
);

export const Ring: React.FC<{ x: number; y: number; t: number; click: number; k?: number }> = ({ x, y, t, click, k = 1 }) => {
  const d = t - click / 1000; // seconds relative to the click
  if (d < -0.6 || d > 1.2) return null;
  const appear = clamp01((d + 0.6) / 0.15);
  const fade = d > 0.35 ? 1 - clamp01((d - 0.35) / 0.85) : 1;
  const pulse = d >= 0 ? clamp01(d / 0.5) : 0;
  const base = 34 * k;
  return (
    <>
      <div style={{ position: 'absolute', left: x - base, top: y - base, width: base * 2, height: base * 2, borderRadius: '50%', border: `${4 * k}px solid ${C.cyan}`, boxShadow: `0 0 ${22 * k}px ${C.cyan}`, opacity: appear * fade }} />
      {d >= 0 && (
        <div style={{ position: 'absolute', left: x - (34 + pulse * 46) * k, top: y - (34 + pulse * 46) * k, width: (34 + pulse * 46) * 2 * k, height: (34 + pulse * 46) * 2 * k, borderRadius: '50%', border: `${3 * k}px solid ${C.cyan}`, opacity: (1 - pulse) * 0.8 }} />
      )}
    </>
  );
};

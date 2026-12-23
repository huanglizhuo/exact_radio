import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { Palette } from './theme';

export function FavoriteHeart({ filled, size = 22, theme }: { filled: boolean; size?: number; theme: Palette }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 20.6 C10.6 19.5 2.7 13.6 2.7 8.6 C2.7 5.7 4.7 3.7 7.4 3.7 C9.5 3.7 11 4.9 12 6.6 C13 4.9 14.5 3.7 16.6 3.7 C19.3 3.7 21.3 5.7 21.3 8.6 C21.3 13.6 13.4 19.5 12 20.6 Z"
        fill={filled ? theme.heartRed : 'none'}
        stroke={filled ? theme.heartRed : theme.ink}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ShuffleIcon({ color, size = 21 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SettingsIcon({ theme, size = 21 }: { theme: Palette; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={3.1} fill="none" stroke={theme.ink} strokeWidth={1.8} />
      <Path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.79 1.03 1.51 1H21a2 2 0 1 1 0 4h-.09c-.72-.03-1.25.4-1.51 1z"
        fill="none"
        stroke={theme.ink}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function VolumeIcon({ muted, theme }: { muted: boolean; theme: Palette }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24">
      <Path d="M4 9.5h4l5-4v13l-5-4H4z" fill={theme.ink} />
      {!muted ? (
        <Path d="M16.5 8.5a5 5 0 0 1 0 7" fill="none" stroke={theme.ink} strokeWidth={1.8} strokeLinecap="round" />
      ) : (
        <Path d="M16.5 9.5l4 5M20.5 9.5l-4 5" fill="none" stroke={theme.muted} strokeWidth={1.8} strokeLinecap="round" />
      )}
    </Svg>
  );
}

export function AlertIcon({ color, size = 16 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9.5} fill="none" stroke={color} strokeWidth={2} />
      <Path d="M12 7.5v5.5M12 16.2v.6" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function TimerIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M9.5 2.5h5M12 2.5v2.7" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={12} cy={13} r={7.8} fill="none" stroke={color} strokeWidth={1.8} />
      <Path d="M12 8.7v4.5l3 2" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M17.8 6.4l1.4-1.4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function ShareIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 3.5v11M7.5 8l4.5-4.5L16.5 8M5 13.5v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function BookTabIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 0-3 3z"
        fill="none"
        stroke={color}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <Path d="M5 19.5V4.5M9 9h6M9 12.5h4.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function ThemeGlyph({ kind, active, theme }: { kind: string; active: boolean; theme: Palette }) {
  const accent = active ? theme.brand : theme.muted;
  const ring = active ? theme.brand : theme.ink;
  return (
    <Svg width={24} height={24} viewBox="0 0 28 28">
      {kind === 'soyuz' ? (
        <>
          <Rect x={2.5} y={2.5} width={23} height={23} rx={4.5} fill="none" stroke={ring} strokeWidth={1.4} />
          <Rect x={8} y={5} width={12} height={2.6} rx={1.3} fill={accent} />
          <Rect x={5} y={9} width={2.6} height={11} rx={1.3} fill={accent} />
          <Circle cx={15.5} cy={15.5} r={6.2} fill="none" stroke={ring} strokeWidth={1.4} />
        </>
      ) : kind === 'jewel' ? (
        <>
          <Rect
            x={2.5}
            y={2.5}
            width={23}
            height={23}
            rx={6}
            fill={active ? theme.chipBg : theme.panel}
            stroke={accent}
            strokeWidth={1.3}
          />
          <Rect x={8.5} y={5} width={11} height={2.5} rx={1.25} fill={accent} />
          <Rect x={5} y={9.5} width={2.5} height={10.5} rx={1.25} fill={accent} />
          <Circle cx={15.4} cy={15.4} r={6.2} fill="none" stroke={ring} strokeWidth={1.45} />
        </>
      ) : kind === 'matrix' ? (
        <>
          <Circle cx={14} cy={14} r={11} fill="#072116" />
          <Path d="M8 10v3m0 2v3m4-11v5m0 2v5m4-11v3m0 2v7m4-10v5" stroke="#78e99b" strokeWidth={1.6} />
        </>
      ) : (
        <>
          <Circle
            cx={14}
            cy={14}
            r={10.5}
            fill="none"
            stroke={accent}
            strokeWidth={1.1}
            strokeDasharray={[3, 2.5]}
          />
          <Circle cx={14} cy={14} r={7.2} fill="none" stroke={ring} strokeWidth={1.5} />
        </>
      )}
    </Svg>
  );
}

export function SearchIcon({ color, size = 21 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={10.8} cy={10.8} r={6.3} fill="none" stroke={color} strokeWidth={1.8} />
      <Path d="M15.5 15.5 20.5 20.5" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function PreviousIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M6 5.5v13" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M18.5 5.8v12.4L9.5 12z" fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}

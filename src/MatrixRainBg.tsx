import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

const CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン01017';
const COL_COUNT = 15;

interface RainColumn {
  leftPct: number;
  glyphs: string[];
  duration: number;
  initialOffset: number;
  travel: number;
  headOpacity: number;
}

function seeded(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function buildColumns(height: number): RainColumn[] {
  const cols: RainColumn[] = [];
  const baseHeight = Math.max(height, 640);
  for (let c = 0; c < COL_COUNT; c++) {
    const len = 14 + Math.floor(seeded(c * 3.1) * 10);
    const glyphs: string[] = [];
    for (let i = 0; i < len; i++) {
      const idx = Math.floor(seeded(c * 31.7 + i * 7.3) * CHARS.length);
      glyphs.push(CHARS[idx]);
    }
    const colHeight = len * 16;
    const travel = baseHeight + colHeight;
    cols.push({
      leftPct: (c + 0.25 + seeded(c * 11.3) * 0.5) * (100 / COL_COUNT),
      glyphs,
      duration: 8500 + Math.floor(seeded(c * 5.7) * 7500),
      initialOffset: -seeded(c * 19.1) * travel,
      travel,
      headOpacity: 0.58 + seeded(c * 13.9) * 0.2,
    });
  }
  return cols;
}

function RainStream({
  col,
  height,
  animate,
}: {
  col: RainColumn;
  height: number;
  animate: boolean;
}) {
  const startY = col.initialOffset;
  const endY = Math.max(height, 640) + 20;
  const translateY = useRef(new Animated.Value(startY)).current;

  useEffect(() => {
    if (!animate) {
      translateY.stopAnimation();
      return;
    }
    const firstFraction = Math.max(0.05, Math.min(1, (endY - startY) / col.travel));
    let cancelled = false;
    let loopAnim: Animated.CompositeAnimation | null = null;

    const firstPass = Animated.timing(translateY, {
      toValue: endY,
      duration: Math.round(col.duration * firstFraction),
      easing: Easing.linear,
      useNativeDriver: true,
    });

    firstPass.start(({ finished }) => {
      if (!finished || cancelled) return;
      translateY.setValue(-col.glyphs.length * 16);
      loopAnim = Animated.loop(
        Animated.timing(translateY, {
          toValue: endY,
          duration: col.duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loopAnim.start();
    });

    return () => {
      cancelled = true;
      firstPass.stop();
      loopAnim?.stop();
    };
  }, [animate, translateY, col.duration, col.travel, col.glyphs.length, startY, endY]);

  const len = col.glyphs.length;

  return (
    <Animated.View
      style={[
        styles.column,
        {
          left: `${col.leftPct}%`,
          transform: [{ translateY }],
        },
      ]}
    >
      {col.glyphs.map((ch, idx) => {
        const isHead = idx === len - 1;
        const progress = idx / Math.max(1, len - 1);
        const alpha = isHead ? col.headOpacity : 0.05 + progress * progress * 0.28;
        return (
          <Text
            key={idx}
            style={[
              styles.glyph,
              {
                color: isHead
                  ? `rgba(53,245,116,${alpha.toFixed(2)})`
                  : `rgba(40,180,90,${alpha.toFixed(2)})`,
              },
            ]}
          >
            {ch}
          </Text>
        );
      })}
    </Animated.View>
  );
}

export function MatrixRainBg({ visible, still }: { visible: boolean; still: boolean }) {
  const { width, height } = useWindowDimensions();
  const columns = useMemo(() => buildColumns(height), [Math.round(height / 120)]);
  const animate = visible && !still;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root]}>
      {/* Soft radial emerald ambient glow behind the center globe */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="matrixGlow" cx="50%" cy="44%" rx="48%" ry="36%">
            <Stop offset="0%" stopColor="#1DF266" stopOpacity="0.16" />
            <Stop offset="55%" stopColor="#0E6B33" stopOpacity="0.07" />
            <Stop offset="100%" stopColor="#020805" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#matrixGlow)" />
      </Svg>

      {/* Sparse vertical katakana + binary rain streams */}
      {columns.map((col, idx) => (
        <RainStream key={idx} col={col} height={height} animate={animate} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#020805',
    overflow: 'hidden',
  },
  column: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
  },
  glyph: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 12,
    lineHeight: 16,
  },
});

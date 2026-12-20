import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// The strip contains 23 views of the pivot, including one frame past each detent.
// Stepped interpolation keeps the crop on a whole frame even at high refresh rates.
const FRAME_HEIGHT = 58;
const FRAME_COUNT = 23;
const PAUSE = 1;
const PLAY = FRAME_COUNT - 2;
const frames = Array.from({ length: FRAME_COUNT }, (_, index) => index);
const strip = {
  inputRange: frames.flatMap(i => [i - 0.5, i + 0.5]),
  outputRange: frames.flatMap(i => [-i * FRAME_HEIGHT, -i * FRAME_HEIGHT]),
  extrapolate: 'clamp' as const,
};

interface LeverProps {
  playing: boolean;
  disabled: boolean;
  reducedMotion: boolean;
  ink: string;
  playLabel: string;
  pauseLabel: string;
  onToggle: () => void;
}

export function SoyuzLever({ playing, disabled, reducedMotion, ink, playLabel, pauseLabel, onToggle }: LeverProps) {
  const target = playing ? PLAY : PAUSE;
  const position = useRef(new Animated.Value(target)).current;
  const offset = useMemo(() => position.interpolate(strip), [position]);

  const settle = useCallback(() => {
    if (reducedMotion || disabled) {
      position.setValue(target);
      return;
    }
    const motion = Animated.sequence([
      Animated.timing(position, {
        toValue: playing ? PLAY + 1 : PAUSE - 1,
        easing: Easing.bezier(0.33, 0, 0.32, 1),
        duration: 174,
        useNativeDriver: true,
      }),
      Animated.timing(position, {
        toValue: target,
        easing: Easing.out(Easing.quad),
        duration: 66,
        useNativeDriver: true,
      }),
    ]);
    motion.start();
  }, [position, disabled, reducedMotion, target, playing]);

  const previousTarget = useRef(target);
  useEffect(() => {
    if (disabled) {
      position.setValue(previousTarget.current);
      return;
    }
    if (previousTarget.current !== target) settle();
    else position.setValue(target);
    previousTarget.current = target;
    return () => position.stopAnimation();
  }, [position, target, settle, disabled]);

  const [pauseOpacity, playOpacity] = useMemo(() => [
    position.interpolate({ inputRange: [PAUSE, PLAY], outputRange: [1, 0.35], extrapolate: 'clamp' }),
    position.interpolate({ inputRange: [PAUSE, PLAY], outputRange: [0.35, 1], extrapolate: 'clamp' }),
  ], [position]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onPanResponderGrant: () => position.stopAnimation(),
    onPanResponderMove: (_, { dx }) => {
      const next = target + dx * (PLAY - PAUSE) / 42;
      position.setValue(Math.min(PLAY, Math.max(PAUSE, next)));
    },
    onPanResponderRelease: (_, { dx, dy }) => {
      const tap = Math.abs(dx) < 5 && Math.abs(dy) < 8;
      const crossed = playing ? dx <= -14 : dx >= 14;
      if (!disabled && (tap || crossed)) onToggle();
      else settle();
    },
    onPanResponderTerminate: settle,
  }), [disabled, playing, target, position, onToggle, settle]);

  function indicator(play: boolean) {
    const selected = playing === play;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={play ? playLabel : pauseLabel}
        accessibilityState={{ selected, disabled }}
        aria-pressed={selected}
        disabled={disabled}
        onPress={() => { if (!selected) onToggle(); }}
        style={[styles.icon, play ? styles.right : styles.left]}
      >
        <Animated.View style={{ opacity: play ? playOpacity : pauseOpacity }}>
          <Svg width={12} height={12} viewBox="0 0 12 12">
            <Path d={play ? 'M1 0.5 11.5 6 1 11.5Z' : 'M1 1h3.7v10H1zM7 1h3.7v10H7z'} fill={ink} />
          </Svg>
        </Animated.View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.control, disabled && styles.disabled]}>
      <View pointerEvents="none" style={styles.window}>
        <Animated.Image
          source={require('../assets/soyuz-lever.png')}
          resizeMode="stretch"
          fadeDuration={0}
          style={[styles.strip, { transform: [{ translateY: offset }] }]}
        />
      </View>
      {indicator(false)}
      <View
        {...pan.panHandlers}
        accessible={false}
        style={[styles.handle, !disabled && styles.interactive]}
      />
      {indicator(true)}
    </View>
  );
}

const styles = StyleSheet.create({
  control: { width: 100, height: 44, flexDirection: 'row', alignItems: 'center' },
  disabled: { opacity: 0.5 },
  window: { position: 'absolute', top: 0, left: 8, width: 84, height: FRAME_HEIGHT, overflow: 'hidden' },
  strip: { width: 84, height: FRAME_HEIGHT * FRAME_COUNT },
  icon: { width: 21, height: 44, justifyContent: 'center' },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  handle: { flex: 1, height: 44 },
  interactive: { cursor: 'pointer' },
});

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, View } from 'react-native';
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

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const targetRef = useRef(target);
  targetRef.current = target;
  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;

  const settle = useCallback(() => {
    const dest = targetRef.current;
    if (reducedMotion || disabledRef.current) {
      position.setValue(dest);
      return;
    }
    const motion = Animated.sequence([
      Animated.timing(position, {
        toValue: playingRef.current ? PLAY + 1 : PAUSE - 1,
        easing: Easing.bezier(0.33, 0, 0.32, 1),
        duration: 174,
        useNativeDriver: true,
      }),
      Animated.timing(position, {
        toValue: dest,
        easing: Easing.out(Easing.quad),
        duration: 66,
        useNativeDriver: true,
      }),
    ]);
    motion.start();
  }, [position, reducedMotion]);

  const settleRef = useRef(settle);
  settleRef.current = settle;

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

  const dragStartRef = useRef(target);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabledRef.current,
    onMoveShouldSetPanResponder: () => !disabledRef.current,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      position.stopAnimation();
      dragStartRef.current = targetRef.current;
    },
    onPanResponderMove: (_, { dx }) => {
      const next = dragStartRef.current + dx * (PLAY - PAUSE) / 42;
      position.setValue(Math.min(PLAY, Math.max(PAUSE, next)));
    },
    onPanResponderRelease: (_, { dx, dy }) => {
      const tap = Math.abs(dx) < 6 && Math.abs(dy) < 10;
      const crossed = playingRef.current ? dx <= -14 : dx >= 14;
      if (!disabledRef.current && (tap || crossed)) onToggleRef.current();
      else settleRef.current();
    },
    onPanResponderTerminate: () => settleRef.current(),
  }), [position]);

  const toggle = () => {
    if (!disabledRef.current) onToggleRef.current();
  };

  return (
    <View
      {...pan.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={playing ? pauseLabel : playLabel}
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={toggle}
      // Keyboard and assistive-tech clicks report detail 0; pointer taps are handled by the PanResponder.
      onClick={Platform.OS === 'web' ? (e) => { if ((e.nativeEvent as { detail?: number }).detail === 0) toggle(); } : undefined}
      style={[styles.control, disabled ? styles.disabled : styles.interactive]}
    >
      <View pointerEvents="none" style={styles.window}>
        <Animated.Image
          source={require('../assets/soyuz-lever.png')}
          resizeMode="stretch"
          fadeDuration={0}
          style={[styles.strip, { transform: [{ translateY: offset }] }]}
        />
      </View>
      <View pointerEvents="none" style={[styles.icon, styles.left]}>
        <Animated.View style={{ opacity: pauseOpacity }}>
          <Svg width={12} height={12} viewBox="0 0 12 12">
            <Path d="M1 1h3.7v10H1zM7 1h3.7v10H7z" fill={ink} />
          </Svg>
        </Animated.View>
      </View>
      <View pointerEvents="none" style={styles.handle} />
      <View pointerEvents="none" style={[styles.icon, styles.right]}>
        <Animated.View style={{ opacity: playOpacity }}>
          <Svg width={12} height={12} viewBox="0 0 12 12">
            <Path d="M1 0.5 11.5 6 1 11.5Z" fill={ink} />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  control: { width: 100, height: 44, flexDirection: 'row', alignItems: 'center' },
  disabled: { opacity: 0.5 },
  interactive: { cursor: 'pointer' },
  window: { position: 'absolute', top: 0, left: 8, width: 84, height: FRAME_HEIGHT, overflow: 'hidden' },
  strip: { width: 84, height: FRAME_HEIGHT * FRAME_COUNT },
  icon: { width: 21, height: 44, justifyContent: 'center' },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  handle: { flex: 1, height: 44 },
});

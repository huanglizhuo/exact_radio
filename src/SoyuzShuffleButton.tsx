import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

interface ShuffleProps {
  label: string;
  accessibilityLabel: string;
  busy: boolean;
  reducedMotion: boolean;
  onPress: () => void;
}

export function SoyuzShuffleButton({ label, accessibilityLabel, busy, reducedMotion, onPress }: ShuffleProps) {
  const depth = useRef(new Animated.Value(0)).current;
  const held = useRef(false);
  const descending = useRef(false);

  useEffect(() => () => depth.stopAnimation(), [depth]);

  function rebound() {
    if (reducedMotion) {
      depth.setValue(0);
      return;
    }
    Animated.spring(depth, {
      toValue: 0,
      mass: 0.62,
      stiffness: 770,
      damping: 20,
      useNativeDriver: true,
    }).start();
  }

  function pressIn() {
    held.current = true;
    if (reducedMotion) {
      depth.setValue(1);
      return;
    }
    descending.current = true;
    Animated.timing(depth, {
      toValue: 1,
      duration: 85,
      easing: Easing.bezier(0.27, 0, 0.32, 1),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      descending.current = false;
      // A quick tap still completes its downstroke without delaying tuning.
      if (!held.current) rebound();
    });
  }

  function release() {
    if (!held.current) return;
    held.current = false;
    if (!descending.current) rebound();
  }

  // Keep the same animation graph while tuning changes the disabled state.
  const { transform, shade } = useMemo(() => {
    const travel = (up: number, down: number) =>
      depth.interpolate({ inputRange: [0, 1], outputRange: [up, down] });
    return {
      transform: [
        { translateY: travel(-0.35, 1.35) },
        { scaleX: travel(1, 0.985) },
        { scaleY: travel(1, 0.925) },
      ],
      shade: depth.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    };
  }, [depth]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPressIn={pressIn}
      onPressOut={release}
      onPress={() => {
        release();
        onPress();
      }}
      style={styles.hitArea}
    >
      <View pointerEvents="none" style={styles.housing}>
        <Image source={require('../assets/soyuz-shuffle-bezel.png')} style={styles.surface} resizeMode="stretch" />
        <Animated.View style={[styles.key, !reducedMotion && { transform }]}>
          <Image source={require('../assets/soyuz-shuffle-cap.png')} style={styles.surface} resizeMode="stretch" />
          <Animated.View style={[styles.recess, { opacity: shade }]} />
          <View style={styles.print}>
            <Svg width={17} height={17} viewBox="0 0 18 18">
              <Path
                d="M1 5h2c6 0 5 8 11 8h2m-3-3 3 3-3 3M1 13h2c6 0 5-8 11-8h2m-3-3 3 3-3 3"
                stroke="#673917"
                strokeWidth="1.7"
                fill="none"
                strokeLinejoin="round"
              />
            </Svg>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{label}</Text>
          </View>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hitArea: { width: 106, flexShrink: 1, height: 44, justifyContent: 'center' },
  housing: {
    height: 34,
    borderRadius: 8,
    boxShadow: '0 4px 6px rgba(45, 37, 22, 0.22), 0 1px 1px rgba(46, 40, 27, 0.16)',
  },
  surface: { position: 'absolute', width: '100%', height: '100%' },
  key: { position: 'absolute', top: 3, bottom: 3, left: 3, right: 3, justifyContent: 'center' },
  recess: {
    ...StyleSheet.absoluteFill,
    borderRadius: 5.5,
    backgroundColor: 'rgba(108, 48, 5, 0.16)',
    boxShadow: 'inset 0 2px 3px rgba(77, 37, 5, 0.46)',
  },
  print: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { color: '#643718', fontSize: 13, fontWeight: '700', flexShrink: 1 },
});

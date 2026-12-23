import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderHandlers,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ToastOverlay } from './ToastOverlay';
import { useRadio } from './store';

interface SheetFrameProps {
  visible: boolean;
  onClose: () => void;
  closeLabel: string;
  showToast?: boolean;
  sheetStyle?: StyleProp<ViewStyle>;
  children: (dragHandlers: GestureResponderHandlers) => React.ReactNode;
}

const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 0.85;

export function SheetFrame({
  visible,
  onClose,
  closeLabel,
  showToast = true,
  sheetStyle,
  children,
}: SheetFrameProps) {
  const { uiTheme: theme, wide, reducedMotion } = useRadio();
  const insets = useSafeAreaInsets();
  const { height: winHeight } = useWindowDimensions();

  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const tokenRef = useRef(0);
  const closingRef = useRef(false);

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const wideRef = useRef(wide);
  wideRef.current = wide;
  const winHeightRef = useRef(winHeight);
  winHeightRef.current = winHeight;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const animateClose = useCallback(
    (notifyParent: boolean) => {
      if (closingRef.current && !notifyParent) return;
      closingRef.current = true;
      const token = ++tokenRef.current;
      progress.stopAnimation();
      dragY.stopAnimation();

      if (reducedMotionRef.current) {
        progress.setValue(0);
        dragY.setValue(0);
        setMounted(false);
        closingRef.current = false;
        if (notifyParent) onCloseRef.current();
        return;
      }

      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (tokenRef.current !== token || !finished) return;
        dragY.setValue(0);
        setMounted(false);
        closingRef.current = false;
        if (notifyParent) onCloseRef.current();
      });
    },
    [progress, dragY],
  );

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      const token = ++tokenRef.current;
      setMounted(true);
      dragY.setValue(0);
      progress.stopAnimation();
      if (reducedMotionRef.current) {
        progress.setValue(1);
      } else {
        progress.setValue(0);
        Animated.timing(progress, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(() => {
          if (tokenRef.current !== token) return;
        });
      }
    } else if (mounted) {
      animateClose(false);
    }
  }, [visible, mounted, animateClose, dragY, progress]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gs) =>
          !wideRef.current && gs.dy > 6 && Math.abs(gs.dy) > Math.abs(gs.dx),
        onMoveShouldSetPanResponderCapture: (_, gs) =>
          !wideRef.current && gs.dy > 8 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.2,
        onPanResponderGrant: () => {
          dragY.stopAnimation();
        },
        onPanResponderMove: (_, gs) => {
          dragY.setValue(Math.max(0, gs.dy));
        },
        onPanResponderRelease: (_, gs) => {
          if (gs.dy > DISMISS_DISTANCE || gs.vy > DISMISS_VELOCITY) {
            if (reducedMotionRef.current) {
              animateClose(true);
              return;
            }
            const targetY = Math.max(winHeightRef.current * 0.85, 420);
            const token = ++tokenRef.current;
            closingRef.current = true;
            Animated.parallel([
              Animated.timing(dragY, {
                toValue: targetY,
                duration: 200,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
              }),
              Animated.timing(progress, {
                toValue: 0,
                duration: 200,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
              }),
            ]).start(({ finished }) => {
              if (tokenRef.current !== token || !finished) return;
              dragY.setValue(0);
              setMounted(false);
              closingRef.current = false;
              onCloseRef.current();
            });
          } else if (reducedMotionRef.current) {
            dragY.setValue(0);
          } else {
            Animated.spring(dragY, {
              toValue: 0,
              damping: 22,
              stiffness: 260,
              mass: 0.8,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          if (reducedMotionRef.current) {
            dragY.setValue(0);
          } else {
            Animated.spring(dragY, {
              toValue: 0,
              damping: 22,
              stiffness: 260,
              mass: 0.8,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [animateClose, dragY, progress],
  );

  if (!mounted) return null;

  const slideOffset = Math.max(360, winHeight * 0.65);
  const backdropOpacity = progress;
  const sheetTransform = wide
    ? [
        {
          scale: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0.96, 1],
          }),
        },
      ]
    : [
        {
          translateY: Animated.add(
            progress.interpolate({
              inputRange: [0, 1],
              outputRange: [slideOffset, 0],
            }),
            dragY,
          ),
        },
      ];

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => animateClose(true)}
    >
      <View style={[styles.container, wide && styles.containerWide]}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.scrim, opacity: backdropOpacity },
          ]}
        />
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => animateClose(true)}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.paper,
              borderColor: theme.borderColor,
              borderWidth: theme.borderWidth,
              opacity: wide ? progress : 1,
              transform: sheetTransform,
            },
            wide
              ? { borderRadius: theme.radiusSheet }
              : {
                  borderTopLeftRadius: theme.radiusSheet,
                  borderTopRightRadius: theme.radiusSheet,
                  paddingLeft: insets.left,
                  paddingRight: insets.right,
                },
            sheetStyle,
          ]}
        >
          {children(wide ? {} : panResponder.panHandlers)}
        </Animated.View>
        {showToast ? <ToastOverlay inModal /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  containerWide: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    paddingTop: 8,
    overflow: 'hidden',
  },
});

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRadio } from './store';

export function ToastOverlay({ inModal = false }: { inModal?: boolean }) {
  const r = useRadio();
  const { uiTheme: theme, t, wide } = r;
  const insets = useSafeAreaInsets();

  if (!r.toast) return null;

  const topOffset = inModal ? insets.top + (wide ? 24 : 16) : insets.top + 60;
  const actionLabel =
    r.toast.action === 'filters'
      ? t('toast-change-filters')
      : r.toast.action === 'undo'
      ? t('toast-undo')
      : r.toast.action === 'nearby'
      ? t('search-nearby')
      : t('retry');

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          top: topOffset,
          left: Math.max(16, insets.left + 12),
          right: Math.max(16, insets.right + 12),
        },
      ]}
    >
      {r.toast.action ? (
        <Pressable
          onPress={r.tapToast}
          accessibilityRole="button"
          accessibilityLiveRegion="polite"
          hitSlop={6}
          style={({ pressed }) => [
            styles.card,
            styles.cardInteractive,
            {
              backgroundColor: theme.toastDark,
              borderColor: theme.toastBorder,
              borderWidth: 1,
              borderRadius: theme.radiusCard,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text style={[styles.text, { color: theme.iconCream, fontFamily: theme.fontMeta }]}>
            {r.toast.text}
          </Text>
          <View
            style={[
              styles.actionPill,
              {
                borderColor: theme.toastBorder,
                borderRadius: Math.max(4, theme.radiusCard - 2),
              },
            ]}
          >
            <Text style={[styles.actionText, { color: theme.brand, fontFamily: theme.fontMeta }]}>
              {actionLabel}
            </Text>
          </View>
        </Pressable>
      ) : (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.card,
            {
              backgroundColor: theme.toastDark,
              borderRadius: theme.radiusCard,
            },
          ]}
        >
          <Text style={[styles.text, { color: theme.iconCream, fontFamily: theme.fontMeta }]}>
            {r.toast.text}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 999,
    elevation: 20,
  },
  card: {
    maxWidth: 360,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  cardInteractive: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 9,
    gap: 10,
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    flexShrink: 1,
  },
  actionPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  actionText: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
});

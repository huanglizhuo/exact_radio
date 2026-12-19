import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BookTabIcon, RadioTabIcon } from './src/Icons';
import { LibraryScreen } from './src/LibraryScreen';
import { RadioScreen } from './src/RadioScreen';
import { SettingsSheet } from './src/SettingsSheet';
import { RadioProvider, useRadio } from './src/store';
import { useTheme } from './src/theme';

function Shell() {
  const r = useRadio();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = r;

  return (
    <View style={[styles.root, { backgroundColor: theme.paper }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />

      {/* Panels kept mounted so the globe canvas & audio state stay alive */}
      <View style={[styles.panel, r.tab !== 'radio' && styles.hidden]}>
        <RadioScreen />
      </View>
      <View style={[styles.panel, r.tab !== 'library' && styles.hidden]}>
        <LibraryScreen />
      </View>

      {/* Toast Overlay */}
      {r.toast && !r.settingsOpen ? (
        <View
          pointerEvents="box-none"
          style={[styles.toastWrap, { top: insets.top + 60 }]}
        >
          {r.toast.action ? (
            <Pressable
              onPress={r.tapToast}
              style={({ pressed }) => [
                styles.toastCard,
                {
                  backgroundColor: theme.toastDark,
                  borderColor: theme.toastBorder,
                  borderWidth: 1.5,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                },
              ]}
            >
              <Text style={[styles.toastText, { color: theme.iconCream }]}>{r.toast.text}</Text>
              <Text style={[styles.toastAct, { color: theme.iconCream }]}>
                {r.toast.action === 'filters' ? t('toast-change-filters') : t('retry')}
              </Text>
            </Pressable>
          ) : (
            <View style={[styles.toastCard, { backgroundColor: theme.toastDark }]}>
              <Text style={[styles.toastText, { color: theme.iconCream }]}>{r.toast.text}</Text>
            </View>
          )}
        </View>
      ) : null}

      {/* Flush Docked 2-Tab Bottom Bar */}
      <View
        accessibilityRole="tablist"
        style={[
          styles.tabBar,
          {
            backgroundColor: theme.paper,
            borderTopColor: theme.hairline,
            paddingBottom: Math.max(8, insets.bottom),
          },
        ]}
      >
        {(['radio', 'library'] as const).map((tabKey) => {
          const active = r.tab === tabKey;
          const color = active ? theme.navAccent : theme.tabInactive;
          return (
            <Pressable
              key={tabKey}
              onPress={() => r.setTab(tabKey)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [styles.tabItem, { opacity: pressed ? 0.7 : 1 }]}
            >
              {tabKey === 'radio' ? (
                <RadioTabIcon color={color} size={22} />
              ) : (
                <BookTabIcon color={color} size={22} />
              )}
              <Text style={[styles.tabLabel, { color }]}>
                {tabKey === 'radio' ? t('tab-radio') : t('tab-library')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <SettingsSheet />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <RadioProvider>
        <Shell />
      </RadioProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  panel: {
    flex: 1,
    minHeight: 0,
  },
  hidden: {
    display: 'none',
  },
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 20,
  },
  toastCard: {
    maxWidth: 340,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    gap: 3,
  },
  toastText: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  toastAct: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    width: '100%',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});

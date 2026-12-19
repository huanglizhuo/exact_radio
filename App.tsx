import React, { useEffect } from 'react';
import { StyleSheet, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { LibraryScreen } from './src/LibraryScreen';
import { RadioScreen } from './src/RadioScreen';
import { SettingsSheet } from './src/SettingsSheet';
import { RadioProvider, useRadio } from './src/store';

function Shell() {
  const r = useRadio();
  const { theme, uiTheme, t } = r;
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { backgroundColor: theme.paper }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />

      <RadioScreen />

      {/* Toast Overlay */}
      {r.toast && !r.settingsOpen && !r.libraryOpen ? (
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
                  backgroundColor: uiTheme.toastDark,
                  borderColor: uiTheme.toastBorder,
                  borderWidth: 1.5,
                  borderRadius: uiTheme.radiusCard,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                },
              ]}
            >
              <Text style={[styles.toastText, { color: uiTheme.iconCream }]}>
                {r.toast.text}
              </Text>
              <Text style={[styles.toastAct, { color: uiTheme.iconCream }]}>
                {r.toast.action === 'filters' ? t('toast-change-filters') : t('retry')}
              </Text>
            </Pressable>
          ) : (
            <View
              style={[
                styles.toastCard,
                {
                  backgroundColor: uiTheme.toastDark,
                  borderRadius: uiTheme.radiusCard,
                },
              ]}
            >
              <Text style={[styles.toastText, { color: uiTheme.iconCream }]}>
                {r.toast.text}
              </Text>
            </View>
          )}
        </View>
      ) : null}

      <LibraryScreen />
      <SettingsSheet />
    </View>
  );
}

const DevMenuPreferences = requireOptionalNativeModule<{
  setPreferencesAsync?: (prefs: { showFloatingActionButton?: boolean }) => Promise<void>;
}>('DevMenuPreferences');

export default function App() {
  useEffect(() => {
    DevMenuPreferences?.setPreferencesAsync?.({ showFloatingActionButton: false }).catch(() => undefined);
  }, []);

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
});

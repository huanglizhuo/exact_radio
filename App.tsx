import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { LibraryScreen } from './src/LibraryScreen';
import { RadioScreen } from './src/RadioScreen';
import { SettingsSheet } from './src/SettingsSheet';
import { ToastOverlay } from './src/ToastOverlay';
import { RadioProvider, useRadio } from './src/store';

function Shell() {
  const r = useRadio();
  const { theme } = r;

  return (
    <View style={[styles.root, { backgroundColor: theme.paper }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />

      <RadioScreen />

      {!r.settingsOpen && !r.libraryOpen ? <ToastOverlay /> : null}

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
});

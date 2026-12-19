import React from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeGlyph } from './Icons';
import { GENRE_KEYS, MOOD_KEYS, REGION_KEYS, THEME_KEYS, genreName, moodName, regionName, themeName, themeSub } from './i18n';
import { useRadio } from './store';

const PRIVACY_URL = 'https://radio.clothpath.com/privacy/';
const SLEEP_OPTIONS = [null, 15, 30, 45, 60] as const;

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function SettingsSheet() {
  const r = useRadio();
  const { uiTheme: theme, t, wide } = r;
  const insets = useSafeAreaInsets();

  if (!r.settingsOpen) return null;

  const sleepActive = r.sleepEndsAt !== null && r.sleepRemainingMs > 0;

  return (
    <Modal
      visible={r.settingsOpen}
      transparent
      animationType="fade"
      onRequestClose={r.closeSettings}
    >
      <View
        style={[
          styles.backdrop,
          { backgroundColor: theme.scrim },
          wide && styles.backdropWide,
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={r.closeSettings} accessibilityLabel={t('settings-done')} />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.paper,
              borderColor: theme.borderColor,
              borderWidth: theme.borderWidth,
            },
            wide
              ? [styles.sheetWide, { borderRadius: theme.radiusSheet }]
              : {
                  borderTopLeftRadius: theme.radiusSheet,
                  borderTopRightRadius: theme.radiusSheet,
                  paddingBottom: Math.max(32, insets.bottom + 16),
                  maxHeight: '88%',
                },
          ]}
        >
          {/* Grabber */}
          {!wide ? (
            <View style={styles.grabberWrap}>
              <View style={[styles.grabber, { backgroundColor: theme.dash }]} />
            </View>
          ) : null}

          {/* Header */}
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.ink, fontFamily: theme.fontTitle }]}>
              {t('settings-title')}
            </Text>
            <Pressable
              onPress={r.closeSettings}
              style={({ pressed }) => [
                styles.doneBtn,
                {
                  backgroundColor: theme.chipBg,
                  borderRadius: theme.radiusCard,
                  borderWidth: theme.borderWidth,
                  borderColor: theme.borderColor,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              <Text style={[styles.doneText, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                {t('settings-done')}
              </Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Mood Presets */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking }]}>
                {t('sheet-mood')}
              </Text>
              <View style={styles.chipRow}>
                {MOOD_KEYS.map((k) => {
                  const selected = r.mood === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => r.selectMood(k)}
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? theme.brand : theme.chipBg,
                          borderRadius: theme.radiusCard,
                          borderWidth: theme.borderWidth,
                          borderColor: selected ? theme.brandDeep : theme.borderColor,
                          transform: [{ scale: pressed ? 0.96 : 1 }],
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected ? theme.brandInk : theme.ink,
                            fontWeight: selected ? '600' : '500',
                            fontFamily: theme.fontMeta,
                          },
                        ]}
                      >
                        {moodName(t, k)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Regions Multi-Select */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking }]}>
                {t('sheet-regions')}
              </Text>
              <View style={styles.chipRow}>
                {REGION_KEYS.map((k) => {
                  const selected = k === 'all' ? r.regions.length === 0 : r.regions.includes(k);
                  return (
                    <Pressable
                      key={k}
                      onPress={() => r.toggleRegion(k)}
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? theme.ink : theme.chipBg,
                          borderRadius: theme.radiusCard,
                          borderWidth: theme.borderWidth,
                          borderColor: selected ? theme.ink : theme.borderColor,
                          transform: [{ scale: pressed ? 0.96 : 1 }],
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected ? theme.paper : theme.ink,
                            fontWeight: selected ? '600' : '500',
                            fontFamily: theme.fontMeta,
                          },
                        ]}
                      >
                        {k === 'all' ? t('filter-world') : regionName(t, k)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Genre Single-Select */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking }]}>
                {t('sheet-genre')}
              </Text>
              <View style={styles.chipRow}>
                {GENRE_KEYS.map((k) => {
                  const selected = r.genre === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => r.selectGenre(k)}
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? theme.ink : theme.chipBg,
                          borderRadius: theme.radiusCard,
                          borderWidth: theme.borderWidth,
                          borderColor: selected ? theme.ink : theme.borderColor,
                          transform: [{ scale: pressed ? 0.96 : 1 }],
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected ? theme.paper : theme.ink,
                            fontWeight: selected ? '600' : '500',
                            fontFamily: theme.fontMeta,
                          },
                        ]}
                      >
                        {genreName(t, k)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 4 Themes */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking }]}>
                {t('settings-theme-heading')}
              </Text>
              <View style={styles.themeGrid}>
                {THEME_KEYS.map((k) => {
                  const active = r.globeTheme === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => r.selectTheme(k)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      style={({ pressed }) => [
                        styles.themeCard,
                        {
                          backgroundColor: active ? theme.chipBg : theme.panel,
                          borderRadius: theme.radiusCard,
                          borderColor: active ? theme.brand : theme.borderColor,
                          transform: [{ scale: pressed ? 0.97 : 1 }],
                        },
                      ]}
                    >
                      <View style={styles.themeCardTop}>
                        <View style={[styles.glyphBox, { backgroundColor: theme.paper, borderRadius: Math.max(3, theme.radiusCard - 6) }]}>
                          <ThemeGlyph kind={k} active={active} theme={theme} />
                        </View>
                        {active ? <View style={[styles.activeDot, { backgroundColor: theme.brand }]} /> : null}
                      </View>
                      <Text style={[styles.cardTitle, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                        {themeName(t, k)}
                      </Text>
                      <Text style={[styles.cardSub, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                        {themeSub(t, k)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Experience Preferences */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking }]}>
                {t('sheet-prefs')}
              </Text>
              <Pressable
                onPress={r.toggleCuratedMode}
                accessibilityRole="switch"
                accessibilityState={{ checked: r.curatedMode }}
                style={({ pressed }) => [
                  styles.switchRow,
                  {
                    backgroundColor: theme.panel,
                    borderRadius: theme.radiusCard,
                    borderWidth: theme.borderWidth,
                    borderColor: theme.borderColor,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  },
                ]}
              >
                <View style={styles.switchTextCol}>
                  <Text style={[styles.cardTitle, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                    {t('pref-curated-title')}
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                    {t('pref-curated-sub')}
                  </Text>
                </View>
                <View
                  style={[
                    styles.switchBadge,
                    {
                      backgroundColor: r.curatedMode ? theme.ink : theme.chipBg,
                      borderRadius: theme.radiusCard,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.switchBadgeText,
                      { color: r.curatedMode ? theme.paper : theme.muted, fontFamily: theme.fontMeta },
                    ]}
                  >
                    {r.curatedMode ? t('pref-on') : t('pref-off')}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={r.toggleTuningStatic}
                accessibilityRole="switch"
                accessibilityState={{ checked: r.tuningStatic }}
                style={({ pressed }) => [
                  styles.switchRow,
                  {
                    backgroundColor: theme.panel,
                    borderRadius: theme.radiusCard,
                    borderWidth: theme.borderWidth,
                    borderColor: theme.borderColor,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  },
                ]}
              >
                <View style={styles.switchTextCol}>
                  <Text style={[styles.cardTitle, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                    {t('pref-static-title')}
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                    {t('pref-static-sub')}
                  </Text>
                </View>
                <View
                  style={[
                    styles.switchBadge,
                    {
                      backgroundColor: r.tuningStatic ? theme.ink : theme.chipBg,
                      borderRadius: theme.radiusCard,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.switchBadgeText,
                      { color: r.tuningStatic ? theme.paper : theme.muted, fontFamily: theme.fontMeta },
                    ]}
                  >
                    {r.tuningStatic ? t('pref-on') : t('pref-off')}
                  </Text>
                </View>
              </Pressable>
            </View>

            {/* Sleep Timer */}
            <View style={styles.section}>
              <View style={styles.sleepHeaderRow}>
                <Text style={[styles.sectionLabel, { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking }]}>
                  {t('sleep-title')}
                </Text>
                {sleepActive ? (
                  <Text style={[styles.sleepCountdown, { color: theme.brandDeep, fontFamily: theme.fontMeta }]}>
                    {formatCountdown(r.sleepRemainingMs)}
                  </Text>
                ) : null}
              </View>
              <View style={styles.chipRow}>
                {SLEEP_OPTIONS.map((opt) => {
                  const selected =
                    opt === null
                      ? !sleepActive
                      : sleepActive && Math.abs(r.sleepRemainingMs - opt * 60_000) < 60_000;
                  return (
                    <Pressable
                      key={opt === null ? 'off' : String(opt)}
                      onPress={() => r.setSleepTimer(opt)}
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? theme.ink : theme.chipBg,
                          borderRadius: theme.radiusCard,
                          borderWidth: theme.borderWidth,
                          borderColor: selected ? theme.ink : theme.borderColor,
                          transform: [{ scale: pressed ? 0.96 : 1 }],
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected ? theme.paper : theme.ink,
                            fontWeight: selected ? '600' : '500',
                            fontFamily: theme.fontMeta,
                          },
                        ]}
                      >
                        {opt === null ? t('sleep-off') : t('sleep-minutes', { n: String(opt) })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Privacy Policy Link */}
            <Pressable
              onPress={() => Linking.openURL(PRIVACY_URL).catch(() => undefined)}
              style={styles.privacyLink}
            >
              <Text style={[styles.privacyText, { color: theme.muted }]}>{t('privacy-policy')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropWide: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    paddingHorizontal: 22,
    paddingTop: 8,
    overflow: 'hidden',
  },
  sheetWide: {
    width: 520,
    maxWidth: '100%',
    maxHeight: '88%',
    borderRadius: 28,
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  grabberWrap: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  doneBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scrollContent: {
    gap: 18,
    paddingBottom: 12,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 14,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 140,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    gap: 6,
  },
  themeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  glyphBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    gap: 12,
  },
  switchTextCol: {
    flex: 1,
    gap: 2,
  },
  switchBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  switchBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sleepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sleepCountdown: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  privacyLink: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyText: {
    fontSize: 13,
  },
});

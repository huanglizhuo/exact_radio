import React from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// Theme switching is temporarily disabled (locked to Soyuz IMP); will be supported in the future.
// import { ThemeGlyph } from './Icons';
// import { THEME_KEYS, themeName, themeSub } from './i18n';
import { SheetFrame } from './SheetFrame';
import { MOOD_KEYS, moodName } from './i18n';
import { useRadio, useSleepCountdown } from './store';

const PRIVACY_URL = 'https://radio.clothpath.com/privacy/';
const SLEEP_OPTIONS = [null, 15, 30, 45, 60] as const;

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function SleepCountdownText({
  sleepEndsAt,
  color,
  fontFamily,
}: {
  sleepEndsAt: number | null;
  color: string;
  fontFamily?: string;
}) {
  const sleepRemainingMs = useSleepCountdown();
  if (sleepEndsAt === null || sleepRemainingMs <= 0) return null;
  return (
    <Text style={[styles.sleepCountdown, { color, fontFamily }]}>
      {formatCountdown(sleepRemainingMs)}
    </Text>
  );
}

export function SettingsSheet() {
  const r = useRadio();
  const { uiTheme: theme, t, wide } = r;
  const insets = useSafeAreaInsets();

  const sleepActive = r.sleepEndsAt !== null;

  return (
    <SheetFrame
      visible={r.settingsOpen}
      onClose={r.closeSettings}
      closeLabel={t('settings-done')}
      showToast
      sheetStyle={
        wide
          ? styles.sheetWide
          : {
              paddingBottom: Math.max(32, insets.bottom + 16),
              maxHeight: '88%',
            }
      }
    >
      {(dragHandlers) => (
        <View style={[styles.inner, wide && styles.innerWide]}>
          <View {...dragHandlers}>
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
                accessibilityRole="button"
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
                      accessibilityRole="button"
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
              <Text style={[styles.moodHint, { color: r.mood ? theme.brandDeep : theme.muted, fontFamily: theme.fontMeta }]}>
                {r.mood ? t('mood-active-hint', { mood: moodName(t, r.mood) }) : t('mood-idle-hint')}
              </Text>
            </View>

            {/*
              Theme switcher temporarily disabled: default is locked to Soyuz IMP.
              Multi-theme switching will be supported in a future release.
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
            */}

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
                      borderWidth: theme.borderWidth,
                      borderColor: r.curatedMode ? theme.ink : theme.borderColor,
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
                      borderWidth: theme.borderWidth,
                      borderColor: r.tuningStatic ? theme.ink : theme.borderColor,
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
                <SleepCountdownText
                  sleepEndsAt={r.sleepEndsAt}
                  color={theme.brandDeep}
                  fontFamily={theme.fontMeta}
                />
              </View>
              <View style={styles.chipRow}>
                {SLEEP_OPTIONS.map((opt) => {
                  const selected =
                    opt === null
                      ? !sleepActive
                      : sleepActive && r.sleepPresetMinutes === opt;
                  return (
                    <Pressable
                      key={opt === null ? 'off' : String(opt)}
                      onPress={() => r.setSleepTimer(opt)}
                      accessibilityRole="button"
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
              accessibilityRole="link"
              style={styles.privacyLink}
            >
              <Text style={[styles.privacyText, { color: theme.muted }]}>{t('privacy-policy')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      )}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  sheetWide: {
    width: 520,
    maxWidth: '100%',
    maxHeight: '88%',
    paddingTop: 0,
  },
  inner: {
    flexShrink: 1,
    paddingHorizontal: 22,
  },
  innerWide: {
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
  moodHint: {
    fontSize: 12,
    lineHeight: 17,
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

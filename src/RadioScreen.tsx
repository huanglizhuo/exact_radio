import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlobeView } from './GlobeView';
import { AlertIcon, FavoriteHeart, MoonIcon, SettingsIcon, ShareIcon, ShuffleIcon, VolumeIcon } from './Icons';
import { estimateLocalTime, stationLongitude } from './radio';
import { useRadio } from './store';
import { useTheme } from './theme';

const SLEEP_OPTIONS = [null, 15, 30, 45, 60] as const;

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function SignalBars({
  color,
  width = 14,
  height = 12,
  barWidth = 2.5,
  gap = 2,
  still,
}: {
  color: string;
  width?: number;
  height?: number;
  barWidth?: number;
  gap?: number;
  still: boolean;
}) {
  const a = useRef(new Animated.Value(0.34)).current;
  const b = useRef(new Animated.Value(0.52)).current;
  const c = useRef(new Animated.Value(0.26)).current;

  useEffect(() => {
    if (still) {
      a.setValue(0.55);
      b.setValue(0.85);
      c.setValue(0.45);
      return;
    }
    const loop = (val: Animated.Value, lo: number, hi: number, ms: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, { toValue: hi, duration: ms, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(val, { toValue: lo, duration: ms, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      );
    const anims = [loop(a, 0.28, 0.96, 335), loop(b, 0.28, 1.0, 445), loop(c, 0.26, 0.98, 565)];
    anims.forEach((an) => an.start());
    return () => anims.forEach((an) => an.stop());
  }, [a, b, c, still]);

  return (
    <View style={{ width, height, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap }}>
      {[a, b, c].map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: barWidth,
            height,
            borderRadius: barWidth / 2,
            backgroundColor: color,
            transform: [
              { translateY: height / 2 },
              { scaleY: v },
              { translateY: -height / 2 },
            ],
          }}
        />
      ))}
    </View>
  );
}

function titleTag(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  return s.length <= 14 ? s.charAt(0).toUpperCase() + s.slice(1) : s.slice(0, 14);
}

export function RadioScreen() {
  const r = useRadio();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t, wide, current } = r;
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);

  const localTime = (() => {
    if (!current) return '';
    const lon = stationLongitude(current);
    return lon === null ? '' : estimateLocalTime(lon);
  })();

  const sleepActive = r.sleepEndsAt !== null && r.sleepRemainingMs > 0;

  const pillLabel = (() => {
    if (r.filterSummary) {
      return r.curatedMode && !r.mood ? `${r.filterSummary} · ${r.isZh ? '精选' : 'Curated'}` : r.filterSummary;
    }
    return r.curatedMode
      ? `${t('filter-world')} · ${r.isZh ? '精选' : 'Curated'}`
      : t('filter-world');
  })();

  const handleShare = async () => {
    if (!current) return;
    const place = current.country || current.countryCode;
    const headline = localTime
      ? t('share-postcard-time', { flag: current.flag, name: current.name, place, time: localTime })
      : t('share-postcard', { flag: current.flag, name: current.name, place });
    const origin =
      Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://radio.clothpath.com/app';
    const url = `${origin}?station=${encodeURIComponent(current.id)}`;
    const message = `${headline}\n${url}`;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: current.name, text: headline, url });
          return;
        } catch {
          // User canceled or share unsupported; fall back to clipboard.
        }
      }
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(message);
          r.showToast(t('share-copied'));
          return;
        } catch {
          // fall through
        }
      }
    }
    try {
      await Share.share({ message });
    } catch {
      // ignore dismissed share sheet
    }
  };

  const lampBg = r.lampColor === 'brand' ? theme.brand : r.lampColor === 'amber' ? theme.amber : theme.lampIdle;
  const barColor = r.scanning || r.buffering ? theme.amber : theme.brand;
  const showFaceInfo = r.showStation;
  const titleText = showFaceInfo && current ? current.name : r.scanning ? t('status-tuning') : t('status-empty-title');

  const metaLine = (() => {
    if (!showFaceInfo || !current) return '';
    const parts: string[] = [];
    if (current.country) parts.push(`${current.flag} ${current.country}`);
    if (localTime) parts.push(r.isZh ? `当地 ${localTime}` : `${localTime} local`);
    const topTags = current.tags.map(titleTag).filter(Boolean).slice(0, 2);
    parts.push(...topTags);
    return parts.join(' · ');
  })();

  const shareDisabled = !showFaceInfo || !current;

  return (
    <View style={[styles.root, { backgroundColor: theme.paper, paddingTop: insets.top }]}>
      {/* Compact Top Bar */}
      <View style={[styles.header, wide ? styles.headerWide : styles.headerNarrow]}>
        <Pressable
          onPress={r.openSettings}
          accessibilityRole="button"
          accessibilityLabel={pillLabel}
          style={({ pressed }) => [
            styles.filterPill,
            {
              backgroundColor: theme.glassControl,
              borderColor: theme.chipBorder,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text numberOfLines={1} style={[styles.filterPillText, { color: theme.ink }]}>
            {pillLabel}
          </Text>
          <Text style={[styles.filterCaret, { color: theme.muted }]}>▾</Text>
        </Pressable>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setSleepMenuOpen(true)}
            accessibilityLabel={t('sleep-aria')}
            accessibilityRole="button"
            style={({ pressed }) => [
              sleepActive ? styles.sleepPill : styles.iconBtn,
              sleepActive && { backgroundColor: theme.chipBg },
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <MoonIcon color={sleepActive ? theme.brandDeep : theme.ink} size={20} />
            {sleepActive ? (
              <Text style={[styles.sleepText, { color: theme.brandDeep }]}>
                {formatCountdown(r.sleepRemainingMs)}
              </Text>
            ) : null}
          </Pressable>
          <Pressable
            onPress={r.openSettings}
            accessibilityLabel={t('settings-aria')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <SettingsIcon theme={theme} size={21} />
          </Pressable>
        </View>
      </View>

      {/* Adaptive Body */}
      <View style={[styles.body, wide ? styles.bodyWide : styles.bodyNarrow]}>
        {/* Adaptive Hero Globe */}
        <View style={[styles.globeSlot, wide ? styles.globeSlotWide : styles.globeSlotNarrow]}>
          <View style={[styles.globeBox, wide ? styles.globeBoxWide : styles.globeBoxNarrow]}>
            <GlobeView
              searching={r.globeSearching}
              stationId={current && !r.tuning ? current.id : ''}
              lat={current?.lat ?? 0}
              lon={current?.lon ?? 0}
              hasCoordinates={current?.hasCoordinates ?? false}
              cc={current?.countryCode ?? ''}
              still={r.reducedMotion || !r.radioVisible}
              dark={false}
              aiming={r.globeAiming || r.aimMode}
              theme={r.globeTheme}
              visible={r.radioVisible}
              locked={r.scanning && !r.aimMode}
              onDragStart={r.beginGlobeAim}
              onDragCancel={r.cancelGlobeAim}
              onSettle={r.settleGlobeAim}
              ariaLabel={t('globe-aria')}
            />
          </View>
        </View>

        {/* Bottom Deck (Tight 3-Line Info + Unified Control Row) */}
        <View style={[styles.deck, wide ? styles.deckWide : styles.deckNarrow]}>
          <View style={styles.infoStack}>
            {/* 1. Live Status Line */}
            <View style={styles.statusRow}>
              {r.scanning || r.buffering ? (
                <SignalBars color={barColor} still={r.reducedMotion} />
              ) : (
                <View style={[styles.lampDot, { backgroundColor: lampBg }]} />
              )}
              <Text style={[styles.statusText, { color: theme.muted }]}>
                {r.statusLabel}
              </Text>
            </View>

            {/* 2. Station Name */}
            <Text numberOfLines={2} style={[styles.stationTitle, { color: theme.ink }]}>
              {titleText}
            </Text>

            {/* 3. Single Compact Metadata Line */}
            {showFaceInfo && metaLine ? (
              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.metaLine, { color: theme.muted }]}>
                {metaLine}
              </Text>
            ) : r.scanning ? (
              <Text numberOfLines={1} style={[styles.metaLine, { color: theme.muted }]}>
                {r.tuningHint}
              </Text>
            ) : (
              <Text numberOfLines={1} style={[styles.metaLine, { color: theme.muted }]}>
                {!r.globeDragged && !current ? t('globe-cue') : t('standby-sub')}
              </Text>
            )}

            {/* Inline error or aim controls only when needed */}
            {r.failedPlayer ? (
              <View style={styles.inlineRow}>
                <AlertIcon color={theme.brandDeep} size={15} />
                <Text style={[styles.errorText, { color: theme.brandDeep }]} numberOfLines={1}>
                  {r.errorHint}
                </Text>
                <Pressable onPress={r.retry} style={styles.inlineBtn}>
                  <Text style={[styles.inlineBtnText, { color: theme.ink }]}>{t('retry')}</Text>
                </Pressable>
                <Pressable onPress={r.tune} style={styles.inlineBtn}>
                  <Text style={[styles.inlineBtnText, { color: theme.ink }]}>{t('next')}</Text>
                </Pressable>
              </View>
            ) : r.aimControls ? (
              <View style={styles.inlineRow}>
                {!r.aimNearby ? (
                  <Pressable onPress={r.searchNearby} style={[styles.aimBtn, { backgroundColor: theme.chipBg }]}>
                    <Text style={[styles.aimBtnText, { color: theme.ink }]}>{t('search-nearby')}</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={r.cancelAim} style={[styles.aimBtn, { backgroundColor: theme.panel }]}>
                  <Text style={[styles.aimBtnText, { color: theme.muted }]}>{t('cancel')}</Text>
                </Pressable>
              </View>
            ) : r.scanning ? (
              <View style={styles.inlineRow}>
                <Pressable onPress={r.cancelAim} style={[styles.aimBtn, { backgroundColor: theme.panel }]}>
                  <Text style={[styles.aimBtnText, { color: theme.muted }]}>{t('cancel')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Unified Horizontal Control Deck */}
          <View style={styles.controlsRow}>
            <Pressable
              onPress={r.toggleFav}
              disabled={r.favoriteDisabled}
              accessibilityLabel={t('fav-aria')}
              accessibilityState={{ selected: r.isFav, disabled: r.favoriteDisabled }}
              style={({ pressed }) => [
                styles.outerBtn,
                { opacity: r.favoriteDisabled ? 0.35 : pressed ? 0.65 : 1 },
              ]}
            >
              <FavoriteHeart filled={r.isFav} size={23} theme={theme} />
            </Pressable>

            <View style={styles.primaryCluster}>
              <Pressable
                onPress={r.togglePlay}
                disabled={r.scanning}
                accessibilityLabel={r.wantPlay ? t('pause-aria') : t('play-aria')}
                style={({ pressed }) => [
                  styles.playBtn,
                  {
                    backgroundColor: r.scanning ? theme.chipBg : theme.ink,
                    opacity: r.scanning ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.95 : 1 }],
                  },
                ]}
              >
                {r.wantPlay && !r.scanning ? (
                  <View style={styles.pauseBars}>
                    <View style={[styles.pauseBar, { backgroundColor: theme.paper }]} />
                    <View style={[styles.pauseBar, { backgroundColor: theme.paper }]} />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.playTriangle,
                      {
                        borderLeftColor: r.scanning ? theme.ink : theme.paper,
                        opacity: r.scanning ? 0.45 : 1,
                      },
                    ]}
                  />
                )}
              </Pressable>

              <Pressable
                onPress={r.tune}
                disabled={r.shuffleLocked}
                accessibilityLabel={t('shuffle-aria')}
                style={({ pressed }) => [
                  styles.shufflePill,
                  {
                    backgroundColor: theme.brand,
                    opacity: r.shuffleLocked ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}
              >
                <ShuffleIcon color="#FFFFFF" size={19} />
                <Text style={styles.shufflePillText}>
                  {r.shuffleLocked ? t('shuffle-busy') : t('shuffle')}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleShare}
              disabled={shareDisabled}
              accessibilityLabel={t('share-aria')}
              style={({ pressed }) => [
                styles.outerBtn,
                { opacity: shareDisabled ? 0.35 : pressed ? 0.65 : 1 },
              ]}
            >
              <ShareIcon color={theme.ink} size={21} />
            </Pressable>
          </View>

          {/* Volume Control (Wide Web only) */}
          {wide && Platform.OS === 'web' ? (
            <View style={styles.volumeRow}>
              <Pressable
                onPress={r.toggleMute}
                accessibilityLabel={r.muted || r.volume === 0 ? t('unmute-aria') : t('mute-aria')}
                style={[styles.muteBtn, { backgroundColor: theme.chipBg }]}
              >
                <VolumeIcon muted={r.muted || r.volume === 0} theme={theme} />
              </Pressable>
              <input
                type="range"
                min={0}
                max={100}
                value={r.muted ? 0 : r.volume}
                onChange={(e) => r.setVolume(Number(e.target.value))}
                aria-label={t('volume-aria')}
                style={{ flex: 1, accentColor: theme.brand, cursor: 'pointer' }}
              />
              <Text style={[styles.volumePct, { color: theme.muted }]}>
                {r.muted ? 0 : r.volume}%
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Sleep Timer Picker Modal */}
      {sleepMenuOpen ? (
        <Modal
          visible={sleepMenuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setSleepMenuOpen(false)}
        >
          <View style={[styles.sleepBackdrop, { backgroundColor: theme.scrim }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSleepMenuOpen(false)} />
            <View style={[styles.sleepModal, { backgroundColor: theme.paper }]}>
              <Text style={[styles.sleepModalTitle, { color: theme.ink }]}>{t('sleep-title')}</Text>
              <View style={styles.sleepOptions}>
                {SLEEP_OPTIONS.map((opt) => {
                  const selected =
                    opt === null
                      ? r.sleepEndsAt === null
                      : r.sleepEndsAt !== null &&
                        Math.abs(r.sleepRemainingMs - opt * 60_000) < 60_000;
                  return (
                    <Pressable
                      key={opt === null ? 'off' : String(opt)}
                      onPress={() => {
                        r.setSleepTimer(opt);
                        setSleepMenuOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.sleepOptionBtn,
                        {
                          backgroundColor: selected ? theme.ink : theme.chipBg,
                          transform: [{ scale: pressed ? 0.97 : 1 }],
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.sleepOptionText,
                          { color: selected ? theme.paper : theme.ink },
                        ]}
                      >
                        {opt === null ? t('sleep-off') : t('sleep-minutes', { n: String(opt) })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable onPress={() => setSleepMenuOpen(false)} style={styles.sleepCloseBtn}>
                <Text style={[styles.sleepCloseText, { color: theme.muted }]}>{t('sleep-done')}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    height: 48,
    width: '100%',
    alignSelf: 'center',
  },
  headerWide: {
    maxWidth: 1160,
    paddingHorizontal: 32,
  },
  headerNarrow: {
    paddingHorizontal: 20,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: '68%',
  },
  filterPillText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  filterCaret: {
    fontSize: 11,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepPill: {
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sleepText: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  body: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    alignSelf: 'center',
  },
  bodyWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 1120,
    paddingHorizontal: 40,
    gap: 56,
  },
  bodyNarrow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'space-between',
  },
  globeSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    minHeight: 220,
  },
  globeSlotWide: {
    height: '100%',
    paddingVertical: 16,
  },
  globeSlotNarrow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  globeBox: {
    width: '100%',
    height: '100%',
  },
  globeBoxWide: {
    maxWidth: 520,
    maxHeight: 520,
  },
  globeBoxNarrow: {
    maxWidth: 400,
    maxHeight: 400,
  },
  deck: {
    flexShrink: 0,
    alignItems: 'center',
  },
  deckWide: {
    width: 380,
    maxWidth: '42%',
    paddingVertical: 20,
  },
  deckNarrow: {
    width: '100%',
    paddingTop: 4,
    paddingBottom: 16,
  },
  infoStack: {
    width: '100%',
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  lampDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  stationTitle: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 28,
  },
  metaLine: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  errorText: {
    fontSize: 12.5,
    flexShrink: 1,
    textAlign: 'center',
  },
  inlineBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inlineBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  aimBtn: {
    minHeight: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aimBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  controlsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 6,
    gap: 16,
  },
  primaryCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  outerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseBars: {
    flexDirection: 'row',
    gap: 5,
  },
  pauseBar: {
    width: 4.5,
    height: 17,
    borderRadius: 1.5,
  },
  playTriangle: {
    width: 0,
    height: 0,
    marginLeft: 3.5,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderLeftWidth: 15,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  shufflePill: {
    height: 54,
    paddingHorizontal: 22,
    borderRadius: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shufflePillText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  muteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  volumePct: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    minWidth: 36,
    textAlign: 'right',
  },
  sleepBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sleepModal: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 24,
    padding: 22,
    gap: 14,
  },
  sleepModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  sleepOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  sleepOptionBtn: {
    minWidth: 82,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepOptionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  sleepCloseBtn: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepCloseText: {
    fontSize: 14,
    fontWeight: '500',
  },
});

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlobeView } from './GlobeView';
import { AlertIcon, FavoriteHeart, MoonIcon, SettingsIcon, ShareIcon, ShuffleIcon, VolumeIcon } from './Icons';
import { formatCoords } from './i18n';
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
  width = 16,
  height = 14,
  barWidth = 3,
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
  const barColor = r.scanning || r.buffering ? theme.amber : theme.brandDeep;
  const showFaceInfo = r.showStation;
  const titleText = showFaceInfo && current ? current.name : r.scanning ? t('status-tuning') : t('status-empty-title');

  const bottomSpacer = wide ? 0 : 72 + Math.max(8, insets.bottom);

  return (
    <View style={[styles.root, { backgroundColor: theme.paper, paddingTop: insets.top }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          wide ? styles.headerWide : styles.headerNarrow,
        ]}
      >
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[
            styles.headerTitle,
            { color: theme.ink, fontSize: wide ? 24 : 21 },
          ]}
        >
          {t('app-name')}
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setSleepMenuOpen(true)}
            accessibilityLabel={t('sleep-aria')}
            accessibilityRole="button"
            style={({ pressed }) => [
              sleepActive ? styles.sleepPill : styles.settingsBtn,
              {
                backgroundColor: sleepActive ? theme.chipBg : theme.glassControl,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
            ]}
          >
            <MoonIcon color={sleepActive ? theme.brandDeep : theme.ink} size={17} />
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
            style={({ pressed }) => [
              styles.settingsBtn,
              { backgroundColor: theme.glassControl, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            <SettingsIcon theme={theme} />
          </Pressable>
        </View>
      </View>

      {/* Main Content */}
      <View style={[styles.body, wide ? styles.bodyWide : styles.bodyNarrow]}>
        {/* Globe Container */}
        <View style={[styles.globeSlot, wide ? styles.globeSlotWide : styles.globeSlotNarrow]}>
          <View
            style={[
              styles.globeBox,
              wide ? styles.globeBoxWide : styles.globeBoxNarrow,
            ]}
          >
            <GlobeView
              searching={r.globeSearching}
              stationId={current && !r.tuning ? current.id : ''}
              lat={current?.lat ?? 0}
              lon={current?.lon ?? 0}
              hasCoordinates={current?.hasCoordinates ?? false}
              cc={current?.countryCode ?? ''}
              still={r.reducedMotion || !r.radioVisible}
              dark={theme.dark}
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

        {/* Station Face */}
        <View
          style={[
            styles.faceCard,
            { backgroundColor: theme.paper },
            wide
              ? {
                  width: 400,
                  maxWidth: '42%',
                  borderRadius: 28,
                  borderWidth: 1,
                  borderColor: theme.cardBorder,
                  shadowColor: theme.dark ? '#020C18' : '#124062',
                  shadowOpacity: theme.dark ? 0.45 : 0.12,
                  shadowOffset: { width: 0, height: 18 },
                  shadowRadius: 48,
                  elevation: 8,
                }
              : styles.faceCardNarrow,
          ]}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.faceContent,
              wide ? { padding: 28, gap: 10 } : { paddingHorizontal: 24, paddingTop: 14, paddingBottom: 12, gap: 8 },
            ]}
          >
            {/* Status Row */}
            <View style={styles.statusRow}>
              {r.scanning || r.buffering || r.playing ? (
                <SignalBars color={barColor} still={r.reducedMotion} />
              ) : (
                <View style={[styles.lampDot, { backgroundColor: lampBg }]} />
              )}
              <Text style={[styles.statusText, { color: r.playing ? theme.brandDeep : theme.muted }]}>
                {r.statusLabel}
              </Text>
            </View>

            {/* Station Name */}
            <Text
              numberOfLines={2}
              style={[
                styles.stationTitle,
                { color: theme.ink, fontSize: wide ? 24 : 21 },
              ]}
            >
              {titleText}
            </Text>

            {/* Meta: Flag + Country + Coords OR Tuning Hint OR Standby Sub */}
            <View style={styles.metaArea}>
              {showFaceInfo && current ? (
                <>
                  {current.country ? (
                    <Text style={[styles.countryText, { color: theme.ink }]}>
                      {current.flag} {current.country}
                    </Text>
                  ) : null}
                  {current.hasCoordinates || localTime ? (
                    <Text style={[styles.coordsText, { color: theme.muted }]}>
                      {[
                        current.hasCoordinates ? formatCoords(current.lat, current.lon) : '',
                        localTime ? t('local-time', { time: localTime }) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}
                </>
              ) : r.scanning ? (
                <Text style={[styles.supportingCopy, { color: theme.muted }]}>{r.tuningHint}</Text>
              ) : (
                <Text style={[styles.supportingCopy, { color: theme.muted }]}>{t('standby-sub')}</Text>
              )}
            </View>

            {/* Tags / Error / Cue */}
            <View style={styles.tagSpace}>
              {r.failedPlayer ? (
                <View style={styles.errorRow}>
                  <AlertIcon color={theme.brandDeep} size={16} />
                  <Text style={[styles.errorText, { color: theme.brandDeep }]} numberOfLines={2}>
                    {r.errorHint}
                  </Text>
                  <Pressable onPress={r.retry} style={({ pressed }) => [styles.inlineBtn, { opacity: pressed ? 0.7 : 1 }]}>
                    <Text style={[styles.inlineBtnText, { color: theme.ink }]}>{t('retry')}</Text>
                  </Pressable>
                  <Pressable onPress={r.tune} style={({ pressed }) => [styles.inlineBtn, { opacity: pressed ? 0.7 : 1 }]}>
                    <Text style={[styles.inlineBtnText, { color: theme.ink }]}>{t('next')}</Text>
                  </Pressable>
                </View>
              ) : showFaceInfo && current && current.tags.length > 0 ? (
                <View style={styles.tagsWrap}>
                  {current.tags.slice(0, 6).map((tag) => (
                    <View key={tag} style={[styles.tagPill, { backgroundColor: theme.chipBg }]}>
                      <Text numberOfLines={1} style={[styles.tagText, { color: theme.chipText }]}>
                        #{tag}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : !r.globeDragged && !r.scanning && !current ? (
                <Text style={[styles.cueText, { color: theme.muted }]}>{t('globe-cue')}</Text>
              ) : !current && !r.scanning && wide && Platform.OS === 'web' ? (
                <Text style={[styles.cueText, { color: theme.muted }]}>{t('shortcut-hint')}</Text>
              ) : null}
            </View>

            {/* Aim Controls */}
            {r.aimControls ? (
              <View style={styles.aimRow}>
                {!r.aimNearby ? (
                  <Pressable
                    onPress={r.searchNearby}
                    style={[styles.aimBtn, { backgroundColor: theme.chipBg }]}
                  >
                    <Text style={[styles.aimBtnText, { color: theme.ink }]}>{t('search-nearby')}</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={r.cancelAim} style={[styles.aimBtn, { backgroundColor: theme.panel }]}>
                  <Text style={[styles.aimBtnText, { color: theme.muted }]}>{t('cancel')}</Text>
                </Pressable>
              </View>
            ) : r.scanning ? (
              <View style={styles.aimRow}>
                <Pressable onPress={r.cancelAim} style={[styles.aimBtn, { backgroundColor: theme.panel }]}>
                  <Text style={[styles.aimBtnText, { color: theme.muted }]}>{t('cancel')}</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Primary Controls */}
            <View style={styles.controlsRow}>
              <Pressable
                onPress={r.toggleFav}
                disabled={r.favoriteDisabled}
                accessibilityLabel={t('fav-aria')}
                accessibilityState={{ selected: r.isFav, disabled: r.favoriteDisabled }}
                style={({ pressed }) => [
                  styles.sideControl,
                  {
                    backgroundColor: theme.chipBg,
                    opacity: r.favoriteDisabled ? 0.55 : 1,
                    transform: [{ scale: pressed ? 0.95 : 1 }],
                  },
                ]}
              >
                <FavoriteHeart filled={r.isFav} size={22} theme={theme} />
              </Pressable>

              <Pressable
                onPress={r.togglePlay}
                disabled={r.scanning}
                accessibilityLabel={r.wantPlay ? t('pause-aria') : t('play-aria')}
                style={({ pressed }) => [
                  styles.playControl,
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
                  styles.shuffleWrap,
                  { opacity: r.shuffleLocked ? 0.55 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
                ]}
              >
                <View style={[styles.sideControl, { backgroundColor: theme.chipBg }]}>
                  <ShuffleIcon color={r.shuffleLocked ? theme.muted : theme.ink} size={21} />
                </View>
                {!current && !r.scanning ? (
                  <Text style={[styles.shuffleCaption, { color: theme.muted }]}>{t('shuffle')}</Text>
                ) : null}
              </Pressable>

              {showFaceInfo && current ? (
                <Pressable
                  onPress={handleShare}
                  accessibilityLabel={t('share-aria')}
                  style={({ pressed }) => [
                    styles.shareControl,
                    { backgroundColor: theme.panel, transform: [{ scale: pressed ? 0.95 : 1 }] },
                  ]}
                >
                  <ShareIcon color={theme.ink} size={18} />
                </Pressable>
              ) : null}
            </View>

            {/* Active Filter Pill */}
            {r.filterSummary ? (
              <Pressable
                onPress={r.openSettings}
                style={({ pressed }) => [
                  styles.filterPill,
                  { backgroundColor: theme.chipBg, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={[styles.filterPillText, { color: theme.ink }]} numberOfLines={1}>
                  {t('shuffle-filters', { filters: r.filterSummary })}
                </Text>
              </Pressable>
            ) : null}

            {r.relaxedGenre && showFaceInfo ? (
              <Text style={[styles.supportingCopy, { color: theme.muted, textAlign: 'center' }]}>
                {t('toast-relaxed')}
              </Text>
            ) : null}

            {/* Volume Control (Web wide) */}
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
          </ScrollView>
        </View>
      </View>

      {bottomSpacer > 0 ? <View style={{ height: bottomSpacer }} /> : null}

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
              <Pressable
                onPress={() => setSleepMenuOpen(false)}
                style={styles.sleepCloseBtn}
              >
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
    gap: 8,
    minHeight: 60,
    width: '100%',
    alignSelf: 'center',
  },
  headerWide: {
    maxWidth: 1200,
    paddingHorizontal: 32,
    paddingTop: 18,
    paddingBottom: 8,
  },
  headerNarrow: {
    paddingHorizontal: 22,
    paddingVertical: 4,
  },
  headerTitle: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepPill: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sleepText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  shareControl: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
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
    maxWidth: 1160,
    paddingHorizontal: 48,
    paddingBottom: 84,
    gap: 48,
  },
  bodyNarrow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
  },
  globeSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    minHeight: 0,
  },
  globeSlotWide: {
    flex: 1,
    height: '100%',
  },
  globeSlotNarrow: {
    height: '54%',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  globeBox: {
    width: '100%',
    height: '100%',
  },
  globeBoxWide: {
    maxWidth: 540,
    maxHeight: 540,
  },
  globeBoxNarrow: {
    maxWidth: 380,
    maxHeight: 380,
  },
  faceCard: {
    flexShrink: 0,
    minHeight: 0,
    overflow: 'hidden',
  },
  faceCardNarrow: {
    flex: 1,
    width: '100%',
  },
  faceContent: {
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  lampDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  stationTitle: {
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 28,
  },
  metaArea: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  countryText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  coordsText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  supportingCopy: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  tagSpace: {
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 11,
    maxWidth: 160,
  },
  tagText: {
    fontSize: 12,
    lineHeight: 16,
  },
  cueText: {
    fontSize: 12,
    textAlign: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  errorText: {
    fontSize: 13,
    flexShrink: 1,
    textAlign: 'center',
  },
  inlineBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  inlineBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  aimRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  aimBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aimBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 28,
    paddingTop: 4,
  },
  sideControl: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playControl: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -3,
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
    marginLeft: 4,
    borderTopWidth: 9.5,
    borderBottomWidth: 9.5,
    borderLeftWidth: 16,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  shuffleWrap: {
    alignItems: 'center',
    gap: 4,
  },
  shuffleCaption: {
    fontSize: 11,
    fontWeight: '500',
  },
  filterPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    paddingTop: 8,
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
});
